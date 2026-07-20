/*
 * @mosaicoo/kanban — entry primário: re-exporta o caminho comum (core + ui).
 *
 * Consumidores headless usam '@mosaicoo/kanban/core'; integrações de
 * persistência usam '@mosaicoo/kanban/adapters'.
 */

export * from '@mosaicoo/kanban/core';
export * from '@mosaicoo/kanban/ui';
