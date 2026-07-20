import { CommandResult, KanbanBoard } from '@mosaicoo/kanban/core';

/**
 * Costura entre o GESTO de arrasto e os COMANDOS do core — deliberadamente
 * agnóstica de CDK (docs/01 §6): os componentes traduzem eventos do CDK para
 * estas funções; trocar a engine de drag no futuro não toca em regra alguma.
 *
 * Preview e commit usam o MESMO caminho (board.canMove / moveItem): o que o
 * indicador de drop mostra é exatamente o que o solto faz.
 */

/** O item pode ENTRAR na coluna? (indicador durante o arrasto) */
export function canEnterColumn(
  board: KanbanBoard,
  itemId: string,
  columnId: string,
): boolean {
  return board.canMove(itemId, { column: columnId }).ok;
}

/**
 * Converte o índice VISUAL do drop (posição na lista visível, sem o item
 * arrastado) para o índice da célula no core (ordem manual entre TODOS os
 * itens da célula, sem o movido) — os dois divergem quando há filtro ativo.
 */
export function resolveDropIndex(
  board: KanbanBoard,
  itemId: string,
  columnId: string,
  visibleIndex: number,
): number | undefined {
  const visible = board
    .visibleItemsIn(columnId)
    .filter((item) => item.id !== itemId);
  if (visibleIndex >= visible.length) return undefined; // fim da célula

  const referenceId = visible[visibleIndex]?.id;
  const cellOrder = board.itemsIn(columnId).filter((item) => item.id !== itemId);
  const index = cellOrder.findIndex((item) => item.id === referenceId);
  return index === -1 ? undefined : index;
}

/** Executa o drop como comando do core. */
export function executeDrop(
  board: KanbanBoard,
  itemId: string,
  columnId: string,
  visibleIndex: number,
): CommandResult {
  return board.execute({
    type: 'moveItem',
    itemId,
    to: {
      column: columnId,
      index: resolveDropIndex(board, itemId, columnId, visibleIndex),
    },
  });
}
