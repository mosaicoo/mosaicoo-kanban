import { BoardConfig, KanbanItem } from '@mosaicoo/kanban/core';

import { KanbanChange, KanbanDataAdapter } from './data-adapter';

export interface MemoryAdapterOptions {
  /** Simula rejeição do backend para a mudança (testes/demos de rollback). */
  failOn?(change: KanbanChange): boolean;
}

/**
 * Adapter em memória — referência para demos e testes. Guarda a config como
 * fonte da verdade e aceita `emitRemote()` para simular um evento vindo do
 * servidor (exercita o caminho de tempo real sem rede).
 */
export class MemoryKanbanAdapter implements KanbanDataAdapter {
  private config: BoardConfig;
  private readonly pushes = new Set<(change: KanbanChange) => void>();

  constructor(
    seed: BoardConfig,
    private readonly options: MemoryAdapterOptions = {},
  ) {
    this.config = structuredClone(seed);
  }

  load(): Promise<BoardConfig> {
    return Promise.resolve(structuredClone(this.config));
  }

  persist(change: KanbanChange): Promise<void> {
    if (this.options.failOn?.(change)) {
      return Promise.reject(new Error(`persist rejeitado (${change.type})`));
    }
    this.config = { ...this.config, items: change.items.map((i) => ({ ...i })) };
    return Promise.resolve();
  }

  connect(push: (change: KanbanChange) => void): () => void {
    this.pushes.add(push);
    return () => this.pushes.delete(push);
  }

  /** Simula um evento REMOTO: atualiza a fonte da verdade e avisa os
   * conectados (como um servidor faria). */
  emitRemote(change: KanbanChange): void {
    this.config = { ...this.config, items: change.items.map((i) => ({ ...i })) };
    for (const push of [...this.pushes]) push(change);
  }

  /** Itens atualmente persistidos (inspeção em testes). */
  get items(): readonly KanbanItem[] {
    return this.config.items ?? [];
  }
}
