/**
 * standard-version — versionamento semântico por conventional commits.
 *
 * A versão publicável mora em projects/kanban/package.json (NÃO na raiz, que
 * é `private`). O bump propaga automaticamente para a constante de runtime
 * MKB_VERSION (lição do @mosaicoo/svg-engine: manter a constante em sincronia
 * pelo updater, não à mão) — assim board.MKB_VERSION == versão do pacote.
 *
 * O updater da constante é um MÓDULO por caminho (scripts/version-updater.cjs)
 * — updater inline é serializado e perde as funções (aviso "Unable to obtain
 * updater").
 */
module.exports = {
  // Cabeçalho regenerado a cada release: é o único lugar do CHANGELOG que o
  // standard-version preserva acima da versão mais nova (texto livre entre o
  // cabeçalho e o primeiro título de versão é descartado no próximo release).
  header: "# Changelog\n\nAll notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.\n\n> **Licença.** A partir da 0.3.2 nesta linha de manutenção (Angular 21) — e da versão seguinte à 0.4.0 na linha principal — o projeto é distribuído sob a licença MIT (ver [LICENSE](LICENSE)). As versões já publicadas no npm (0.2.0 a 0.3.1 e 0.4.0) permanecem sob Apache-2.0 e não são alteradas nem republicadas.\n\n",
  // fonte da verdade da versão + arquivos que recebem o bump
  packageFiles: [{ filename: 'projects/kanban/package.json', type: 'json' }],
  bumpFiles: [
    { filename: 'projects/kanban/package.json', type: 'json' },
    {
      filename: 'projects/kanban/core/src/lib/version.ts',
      updater: 'scripts/version-updater.cjs',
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
