/*
 * @mosaicoo/kanban/adapters — contratos de integração (persistência/tempo
 * real), binder de fluxo otimista e adapters de referência.
 *
 * A lib NUNCA persiste nada por conta própria: todo dado entra e sai pelo
 * adapter que o host fornece, já contextualizado (docs/01-arquitetura.md §7-8).
 */

export * from './lib/data-adapter';
export * from './lib/bind-adapter';
export * from './lib/memory-adapter';
export * from './lib/local-storage-adapter';
export * from './lib/rest-adapter';
