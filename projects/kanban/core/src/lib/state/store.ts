import { BoardState, KanbanFilter, KanbanItem } from '../model/types';

/** Congela o snapshot (raso + arrays); os itens são congelados na entrada. */
function freezeState(state: BoardState): BoardState {
  Object.freeze(state.items);
  Object.freeze(state.filters);
  Object.freeze(state.selection);
  Object.freeze(state.columnOrder);
  Object.freeze(state.laneOrder);
  return Object.freeze(state);
}

export function freezeItem(item: KanbanItem): KanbanItem {
  return Object.freeze({ ...item });
}

/**
 * Store imutável POR INSTÂNCIA de board (nada de estado de módulo — higiene
 * de instância, docs/01 §8). Cada mudança produz um snapshot novo e congelado.
 */
export class BoardStore {
  private current: BoardState;
  private listeners = new Set<(state: BoardState) => void>();

  constructor(initial: {
    items: KanbanItem[];
    filters: KanbanFilter[];
    readOnly: boolean;
    columnOrder: string[];
    laneOrder: string[];
  }) {
    this.current = freezeState({
      items: initial.items.map(freezeItem),
      filters: [...initial.filters],
      selection: [],
      readOnly: initial.readOnly,
      columnOrder: [...initial.columnOrder],
      laneOrder: [...initial.laneOrder],
    });
  }

  get state(): BoardState {
    return this.current;
  }

  /** Aplica um patch parcial e notifica os inscritos com o novo snapshot. */
  set(patch: Partial<BoardState>): BoardState {
    this.current = freezeState({ ...this.current, ...patch });
    for (const listener of [...this.listeners]) listener(this.current);
    return this.current;
  }

  subscribe(listener: (state: BoardState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  clear(): void {
    this.listeners.clear();
  }
}
