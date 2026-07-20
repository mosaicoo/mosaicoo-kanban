/*
 * @mosaicoo/kanban/core — núcleo HEADLESS do produto.
 *
 * REGRA ESTRUTURAL (docs/01-arquitetura.md §2): este entry point é TypeScript
 * puro, com ZERO dependências — nada de Angular, DOM, RxJS ou browser APIs.
 * O guard-rail em src/api-surface.spec.ts congela a superfície pública;
 * mudanças aqui são sempre deliberadas.
 */

export * from './lib/version';
