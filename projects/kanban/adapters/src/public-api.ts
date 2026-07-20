/*
 * @mosaicoo/kanban/adapters — contratos de integração (persistência/tempo real)
 * e adapters de referência.
 *
 * A lib NUNCA persiste nada por conta própria: todo dado entra e sai pelo
 * adapter que o host fornece, já contextualizado (docs/01-arquitetura.md §7-8).
 * Os contratos definitivos chegam na F4, tipados sobre o modelo do core (F1).
 */

export * from './lib/data-adapter';
