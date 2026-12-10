/**
 * Gate de saúde de PRÉ-PUBLICAÇÃO (docs/01 §14; feedback: nunca publicar
 * versão quebrada). Valida o pacote REAL que iria ao npm — estrutura +
 * runtime — antes de qualquer publish. Roda em CI (release.yml) e local
 * (`npm run health-gate`). Exit != 0 = aborta o release.
 *
 * Cobre as armadilhas do @mosaicoo/svg-engine:
 *  - .map vazando no pacote (deve ser strip);
 *  - exports map apontando arquivos inexistentes;
 *  - FESM do core quebrado (o bug do 0.1.0: bundle inutilizável em runtime).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const SH = { shell: true }; // Node novo exige shell p/ spawnar .cmd no Windows
const DIST = resolve('dist/kanban');
const fail = (msg) => {
  console.error(`x health-gate: ${msg}`);
  process.exit(1);
};
const ok = (msg) => console.log(`  ok ${msg}`);

if (!existsSync(DIST)) fail('dist/kanban não existe — rode `npm run build` antes.');

// 1) exports map: cada alvo aponta um arquivo existente ------------------------
const pkg = JSON.parse(readFileSync(join(DIST, 'package.json'), 'utf8'));
const expected = ['.', './core', './ui', './adapters', './designer'];
for (const key of expected) {
  const entry = pkg.exports?.[key];
  if (!entry) fail(`exports["${key}"] ausente no package.json publicado`);
  for (const target of [entry.types, entry.default].filter(Boolean)) {
    if (!existsSync(join(DIST, target))) fail(`exports["${key}"] -> ${target} não existe`);
  }
}
if (!pkg.exports['./styles/*.css']) fail('exports["./styles/*.css"] ausente');
ok(`exports map resolve os ${expected.length} entry points + styles`);

// 2) empacota como o npm faria e inspeciona o CONTEÚDO real --------------------
// ARMADILHA: o envelope de `npm pack --json` MUDOU entre versões — o npm 10
// devolve um ARRAY [{files}] e o npm 11 um OBJETO {"<pacote>": {files}}. O CI
// roda npm@latest (exigência do Trusted Publishing), então o gate precisa
// aceitar os dois; sem isso ele quebrava com TypeError no release.
const packed = JSON.parse(
  execFileSync(NPM, ['pack', DIST, '--dry-run', '--json'], { encoding: 'utf8', ...SH }),
);
const listing = Array.isArray(packed) ? packed[0] : Object.values(packed ?? {})[0];
if (!Array.isArray(listing?.files)) {
  fail(`formato inesperado de \`npm pack --json\` (npm ${process.env['npm_config_user_agent'] ?? '?'})`);
}
const files = listing.files.map((f) => f.path);
const maps = files.filter((f) => f.endsWith('.map'));
if (maps.length) fail(`.map vazando no pacote (${maps.length}) — devem ser strip`);
ok(`tarball sem .map (${files.length} arquivos)`);
const hasFesm = files.some((f) => f.startsWith('fesm2022/') && f.endsWith('.mjs'));
const hasTypes = files.some((f) => f.endsWith('.d.ts'));
if (!hasFesm) fail('FESM (fesm2022/*.mjs) ausente no pacote');
if (!hasTypes) fail('typings (*.d.ts) ausentes no pacote');
ok('FESM + typings presentes');
if (!files.includes('LICENSE')) fail('LICENSE ausente no tarball');
if (pkg.license !== 'MIT') fail(`license publicado é "${pkg.license}", esperado "MIT"`);
ok('LICENSE no tarball e license = MIT');

// 3) RUNTIME: importa o FESM do core (zero-dep) e exercita o motor -------------
const coreFesm = join(DIST, pkg.exports['./core'].default);
const core = await import(pathToFileURL(coreFesm).href);
if (typeof core.createBoard !== 'function') fail('createBoard não exportado no runtime');
if (core.MKB_VERSION !== pkg.version) {
  fail(`MKB_VERSION (${core.MKB_VERSION}) != package.version (${pkg.version})`);
}
const board = core.createBoard({
  columns: ['a', 'b'],
  items: [{ id: '1', column: 'a' }],
});
const moved = board.execute({ type: 'moveItem', itemId: '1', to: { column: 'b' } });
if (!moved.ok || board.getItem('1').column !== 'b') fail('moveItem não funcionou no runtime');
if (!core.validateConfig({ columns: ['x'] }).valid) fail('validateConfig quebrado no runtime');
ok(`core roda em runtime (v${core.MKB_VERSION}: createBoard + moveItem + validateConfig)`);

// 4) o tarball realmente instala e resolve os subpaths -------------------------
const tmp = mkdtempSync(join(tmpdir(), 'mkb-gate-'));
try {
  const tgz = execFileSync(NPM, ['pack', DIST, '--pack-destination', tmp], {
    encoding: 'utf8',
    ...SH,
  }).trim();
  execFileSync(NPM, ['init', '-y'], { cwd: tmp, stdio: 'ignore', ...SH });
  execFileSync(NPM, ['install', join(tmp, tgz), 'tslib', '--no-audit', '--no-fund'], {
    cwd: tmp,
    stdio: 'ignore',
    ...SH,
  });
  execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import { createBoard, MKB_VERSION } from '@mosaicoo/kanban/core';
       const b = createBoard({ columns: ['a'], items: [{ id: '1', column: 'a' }] });
       if (b.state.items.length !== 1) { console.error('estado inesperado'); process.exit(2); }
       console.log('installed-import-ok ' + MKB_VERSION);`,
    ],
    { cwd: tmp, stdio: 'inherit' },
  );
  ok('tarball instala e o subpath @mosaicoo/kanban/core resolve');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log('ok health-gate: pacote saudável — liberado para publicar.');
