/**
 * standard-version — versionamento semântico por conventional commits.
 *
 * A versão publicável mora em projects/kanban/package.json (NÃO na raiz, que
 * é `private`). O bump propaga automaticamente para a constante de runtime
 * MKB_VERSION (lição do @mosaicoo/svg-engine: manter a constante em sincronia
 * pelo updater, não à mão) — assim board.MKB_VERSION == versão do pacote.
 */
const VERSION_TS = /(MKB_VERSION\s*=\s*['"])([^'"]+)(['"])/;

/** Updater custom para o arquivo da constante de versão. */
const versionConstUpdater = {
  readVersion(contents) {
    const m = contents.match(VERSION_TS);
    return m ? m[2] : '0.0.0';
  },
  writeVersion(contents, version) {
    return contents.replace(VERSION_TS, `$1${version}$3`);
  },
};

module.exports = {
  // fonte da verdade da versão + arquivos que recebem o bump
  packageFiles: [{ filename: 'projects/kanban/package.json', type: 'json' }],
  bumpFiles: [
    { filename: 'projects/kanban/package.json', type: 'json' },
    {
      filename: 'projects/kanban/core/src/lib/version.ts',
      updater: versionConstUpdater,
    },
  ],
  types: [
    { type: 'feat', section: 'Features' },
    { type: 'fix', section: 'Bug Fixes' },
    { type: 'perf', section: 'Performance' },
    { type: 'refactor', section: 'Refactoring' },
    { type: 'docs', hidden: true },
    { type: 'test', hidden: true },
    { type: 'chore', hidden: true },
  ],
};
