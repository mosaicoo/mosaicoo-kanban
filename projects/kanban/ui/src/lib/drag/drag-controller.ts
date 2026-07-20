import { Injectable } from '@angular/core';

import { CommandResult, KanbanBoard } from '@mosaicoo/kanban/core';

/**
 * Cancelamento por Esc (spike D0/E4): o CDK não cancela drag nativamente.
 * Workaround: Esc arma este flag e dispara um mouseup sintético — o drop
 * acontece, mas os handlers CONSOMEM o flag e não executam comando algum;
 * como a UI renderiza do estado (inalterado), o elemento volta à origem.
 * Instância por board (provider do componente), nunca singleton de módulo.
 */
@Injectable()
export class DragCancelFlag {
  private canceled = false;

  arm(): void {
    this.canceled = true;
  }

  /** Lê E limpa (check-and-clear em todo handler de drop). */
  consume(): boolean {
    const was = this.canceled;
    this.canceled = false;
    return was;
  }
}

/**
 * Costura entre o GESTO de arrasto e os COMANDOS do core — deliberadamente
 * agnóstica de CDK (docs/01 §6): os componentes traduzem eventos do CDK para
 * estas funções; trocar a engine de drag no futuro não toca em regra alguma.
 *
 * Preview e commit usam o MESMO caminho (board.canMove / moveItem): o que o
 * indicador de drop mostra é exatamente o que o solto faz.
 *
 * Uma "célula" é a interseção coluna × lane; sem eixo de lanes, a célula é a
 * coluna inteira (laneId undefined).
 */

/**
 * Id DOM estável da drop list de uma célula (spike D0/E1): as células são
 * conectadas entre si por `cdkDropListConnectedTo` EXPLÍCITO — nada de
 * `cdkDropListGroup`, que auto-conectaria também as listas de reorder de
 * colunas/lanes (ancestrais) e corromperia a detecção de alvo do CDK.
 * encodeURIComponent: ids de grupo podem ter espaço (inválido em id de DOM).
 */
export function cellListId(columnId: string, laneId?: string): string {
  const col = encodeURIComponent(columnId);
  return laneId === undefined
    ? `mkb-cell-${col}`
    : `mkb-cell-${col}--${encodeURIComponent(laneId)}`;
}

/** Id DOM estável da drop list de ENTRIES de um card (bloco items): listas
 * do MESMO field conectam-se entre cards quando 'move-across' está ligado —
 * mesma topologia explícita das células. */
export function entriesListId(cardId: string, field: string): string {
  return `mkb-entries-${encodeURIComponent(cardId)}--${encodeURIComponent(field)}`;
}

/** Fase de um gesto de arraste (outputs de ciclo do board — docs/02 §9). */
export interface KanbanDragLifecycle {
  phase: 'start' | 'end';
  kind: 'card' | 'column' | 'lane' | 'entry';
  id: string;
}

/** Identificação do gesto nos outputs (dragStarted/dragEnded/dragCanceled). */
export interface KanbanDragInfo {
  kind: 'card' | 'column' | 'lane' | 'entry';
  id: string;
}

/** Pergunta de preview para drop de entry entre cards (preview == commit:
 * a célula fornece esta função a partir do board.canMoveEntry). */
export type CanDropEntryFn = (req: {
  fromCardId: string;
  toCardId: string;
  field: string;
  entryId: string;
}) => boolean;

/** O item pode ENTRAR na célula? (indicador durante o arrasto) */
export function canEnterCell(
  board: KanbanBoard,
  itemId: string,
  columnId: string,
  laneId?: string,
): boolean {
  return board.canMove(itemId, { column: columnId, lane: laneId }).ok;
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
  laneId?: string,
): number | undefined {
  const visible = board
    .visibleItemsIn(columnId, laneId)
    .filter((item) => item.id !== itemId);
  if (visibleIndex >= visible.length) return undefined; // fim da célula

  const referenceId = visible[visibleIndex]?.id;
  const cellOrder = board
    .itemsIn(columnId, laneId)
    .filter((item) => item.id !== itemId);
  const index = cellOrder.findIndex((item) => item.id === referenceId);
  return index === -1 ? undefined : index;
}

/** Executa o drop como comando do core. */
export function executeDrop(
  board: KanbanBoard,
  itemId: string,
  columnId: string,
  visibleIndex: number,
  laneId?: string,
): CommandResult {
  return board.execute({
    type: 'moveItem',
    itemId,
    to: {
      column: columnId,
      lane: laneId,
      index: resolveDropIndex(board, itemId, columnId, visibleIndex, laneId),
    },
  });
}
