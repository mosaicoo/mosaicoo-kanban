/*
 * @mosaicoo/kanban/ui — camada visual Angular.
 *
 * Consome exclusivamente a API pública do core (docs/01-arquitetura.md §2);
 * nenhuma regra de negócio ou de domínio vive aqui. Tema por design tokens
 * `--mkb-*` com fallback para os tokens do DS Mosaicoo (§12).
 */

export * from './lib/board/mos-kanban-board';
