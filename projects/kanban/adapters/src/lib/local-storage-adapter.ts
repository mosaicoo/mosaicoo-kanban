import { BoardConfig, KanbanAxisInput, KanbanGroupDef } from '@mosaicoo/kanban/core';

import { KanbanChange, KanbanDataAdapter } from './data-adapter';

/** Reordena os grupos de um eixo (array ou objeto) por uma lista de ids —
 * usado para gravar a ordem de moveGroup na config persistida. */
function reorderAxis(axis: KanbanAxisInput, order: readonly string[]): KanbanAxisInput {
  const groups = Array.isArray(axis) ? axis : axis.groups;
  if (!groups) return axis;
  const idOf = (g: string | KanbanGroupDef) => (typeof g === 'string' ? g : g.id);
  const sorted = [...groups].sort((a, b) => {
    const ia = order.indexOf(idOf(a));
    const ib = order.indexOf(idOf(b));
    return (ia === -1 ? Infinity : ia) - (ib === -1 ? Infinity : ib);
  });
  return Array.isArray(axis) ? sorted : { ...axis, groups: sorted };
}

interface StoredPayload {
  config: BoardConfig;
  /** Última mudança gravada — é o que o evento 'storage' entrega às OUTRAS
   * abas como push de tempo real. */
  lastChange?: KanbanChange;
}

/**
 * Adapter de localStorage — referência de persistência local (playground,
 * protótipos). A CHAVE vem pronta do host (é ele que contextualiza tenant/
 * usuário, docs/01 §8); a lib não inventa chave nenhuma.
 *
 * Tempo real de verdade entre ABAS: o evento nativo 'storage' só dispara nas
 * outras abas — cada gravação local vira push remoto para as demais.
 */
export class LocalStorageKanbanAdapter implements KanbanDataAdapter {
  constructor(
    private readonly storageKey: string,
    private readonly seed: BoardConfig,
  ) {}

  load(): Promise<BoardConfig> {
    const stored = this.read();
    return Promise.resolve(stored?.config ?? structuredClone(this.seed));
  }

  persist(change: KanbanChange): Promise<void> {
    let config = this.read()?.config ?? structuredClone(this.seed);
    config = { ...config, items: change.items.map((i) => ({ ...i })) };
    // grava a nova ordem dos grupos na config (reload reconstrói o eixo)
    if (change.type === 'move-group') {
      if (change.axis === 'columns') {
        config = { ...config, columns: reorderAxis(config.columns, change.order) };
      } else if (config.lanes) {
        config = { ...config, lanes: reorderAxis(config.lanes, change.order) };
      }
    }
    const payload: StoredPayload = { config, lastChange: change };
    localStorage.setItem(this.storageKey, JSON.stringify(payload));
    return Promise.resolve();
  }

  connect(push: (change: KanbanChange) => void): () => void {
    if (typeof window === 'undefined') return () => void 0;
    const handler = (event: StorageEvent): void => {
      if (event.key !== this.storageKey || !event.newValue) return;
      try {
        const payload = JSON.parse(event.newValue) as StoredPayload;
        if (payload.lastChange) push(payload.lastChange);
      } catch {
        // payload alheio/corrompido: ignora
      }
    };
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }

  /** Apaga o estado salvo (ex.: botão "resetar demo" do host). */
  clear(): void {
    localStorage.removeItem(this.storageKey);
  }

  private read(): StoredPayload | null {
    const raw = localStorage.getItem(this.storageKey);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as StoredPayload;
    } catch {
      return null;
    }
  }
}
