import { KanbanEntry, KanbanItem } from '../model/types';

/**
 * Helpers PUROS de entries (itens internos de card) — docs/02 §7.
 * Uma entry vive num array serializável dentro de um campo do card:
 * `card[field]: KanbanEntry[]`. Nada aqui toca estado.
 */

/** Lê as entries de um campo do card; valor ausente/malformado → []. */
export function entriesOf(card: KanbanItem, field: string): KanbanEntry[] {
  const value = card[field];
  if (!Array.isArray(value)) return [];
  return value.filter(
    (e): e is KanbanEntry =>
      typeof e === 'object' && e !== null && typeof (e as { id?: unknown }).id === 'string',
  );
}

export function findEntry(
  card: KanbanItem,
  field: string,
  entryId: string,
): { entry: KanbanEntry; index: number } | null {
  const list = entriesOf(card, field);
  const index = list.findIndex((e) => e.id === entryId);
  return index === -1 ? null : { entry: list[index] as KanbanEntry, index };
}

/** Remove a entry da origem e insere no destino (imutável). Para movimento
 * dentro da MESMA lista, `list` já vem sem a entry — `index` é a posição
 * entre as REMANESCENTES (mesma semântica do moveItem/placeInCell). */
export function insertEntry(
  list: KanbanEntry[],
  entry: KanbanEntry,
  index: number | undefined,
): KanbanEntry[] {
  const next = [...list];
  const at = index === undefined ? next.length : Math.max(0, Math.min(index, next.length));
  next.splice(at, 0, entry);
  return next;
}
