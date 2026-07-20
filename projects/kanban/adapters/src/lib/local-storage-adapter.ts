import { BoardConfig } from '@mosaicoo/kanban/core';

import { KanbanChange, KanbanDataAdapter } from './data-adapter';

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
    const config = this.read()?.config ?? structuredClone(this.seed);
    const payload: StoredPayload = {
      config: { ...config, items: change.items.map((i) => ({ ...i })) },
      lastChange: change,
    };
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
