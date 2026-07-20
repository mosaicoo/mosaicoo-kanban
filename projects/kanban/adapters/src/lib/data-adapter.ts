import {
  BoardConfig,
  CellRef,
  EntryRef,
  KanbanAxis,
  KanbanEntry,
  KanbanItem,
} from '@mosaicoo/kanban/core';

/**
 * Mudança de dados do board, SERIALIZÁVEL — é o que viaja para o adapter
 * (persistência) e o que chega dele (tempo real).
 *
 * `items` é o snapshot completo dos itens APÓS a mudança: adapters de
 * snapshot (localStorage, arquivo) salvam direto; adapters granulares
 * (REST) usam os campos específicos e ignoram o snapshot.
 */
export type KanbanChange = { items: readonly KanbanItem[] } & (
  | { type: 'move'; item: KanbanItem; from: CellRef; to: CellRef }
  | { type: 'add'; item: KanbanItem }
  | {
      type: 'update';
      item: KanbanItem;
      previous: KanbanItem;
      changes: Record<string, unknown>;
    }
  | { type: 'remove'; item: KanbanItem }
  | {
      type: 'move-group';
      axis: KanbanAxis;
      groupId: string;
      from: number;
      to: number;
      /** Nova ordem completa dos ids do eixo (para adapters de snapshot). */
      order: readonly string[];
    }
  | { type: 'move-entry'; entry: KanbanEntry; from: EntryRef; to: EntryRef }
  | {
      type: 'update-entry';
      op: 'add' | 'update' | 'remove';
      cardId: string;
      field: string;
      entry: KanbanEntry;
      previous?: KanbanEntry;
      changes?: Record<string, unknown>;
    }
);

/**
 * Contrato de persistência (docs/01 §7-8). O host entrega o adapter JÁ
 * contextualizado (URL/chaves do tenant corrente, quando aplicável) — a lib
 * não conhece tenant nem autenticação e NUNCA persiste por conta própria.
 */
export interface KanbanDataAdapter {
  /** Carrega a configuração completa do board (com os itens). */
  load(): Promise<BoardConfig>;

  /** Persiste uma mudança aplicada localmente (fluxo otimista: a UI já
   * refletiu; rejeição gera rollback automático no binder). */
  persist(change: KanbanChange): Promise<void>;

  /**
   * Tempo real (opcional): o adapter chama `push` a cada evento REMOTO
   * (nunca com eco das mudanças locais); retorna a função de desinscrição.
   */
  connect?(push: (change: KanbanChange) => void): () => void;
}
