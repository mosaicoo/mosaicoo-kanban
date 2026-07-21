/**
 * Prepara o dist para PUBLICAÇÃO: remove os source maps e os comentários
 * `//# sourceMappingURL=` pendurados (docs/01 §14 — "só-compilado, strip
 * .map, NÃO minificar", lição do @mosaicoo/svg-engine 0.1.0).
 *
 * Sem isto o pacote leva .map desnecessários e os consumidores veem avisos
 * de sourcemap ausente no devtools. Roda no build:release, antes do gate.
 */
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const DIST = resolve('dist/kanban');
const SOURCE_MAP_URL = /\n?\/\/# sourceMappingURL=.*\.map\s*$/;

let removed = 0;
let cleaned = 0;

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      walk(full);
    } else if (name.endsWith('.map')) {
      rmSync(full);
      removed++;
    } else if (name.endsWith('.mjs') || name.endsWith('.d.ts')) {
      const src = readFileSync(full, 'utf8');
      if (SOURCE_MAP_URL.test(src)) {
        writeFileSync(full, src.replace(SOURCE_MAP_URL, '\n'));
        cleaned++;
      }
    }
  }
}

walk(DIST);
console.log(`strip-maps: ${removed} .map removidos, ${cleaned} refs de sourceMappingURL limpas`);
