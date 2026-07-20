import { CdkDropListGroup } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  effect,
  input,
  output,
  signal,
} from '@angular/core';

import {
  KanbanBoard,
  KanbanGroup,
  KanbanItem,
  MKB_VERSION,
  MoveEventData,
} from '@mosaicoo/kanban/core';

import { MosKanbanCardDef } from '../card/kanban-card-def';
import { KanbanDropRejection, MosKanbanColumn } from '../column/mos-kanban-column';

interface ColumnVM {
  column: KanbanGroup;
  items: KanbanItem[];
}

/**
 * <mos-kanban-board> — raiz da camada visual (F2: colunas + cartões + DnD;
 * swimlanes chegam na F3).
 *
 * Recebe um KanbanBoard do core e o REFLETE: nenhuma regra vive aqui. A ponte
 * de reatividade é um signal de versão incrementado a cada `change` do board
 * — zoneless-friendly e OnPush por construção.
 */
@Component({
  selector: 'mos-kanban-board',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkDropListGroup, MosKanbanColumn],
  template: `
    @if (error(); as message) {
      <div class="mkb-state mkb-error" role="alert">
        <span class="mkb-state-title">Não foi possível carregar o board</span>
        <span class="mkb-state-hint">{{ message }}</span>
      </div>
    } @else if (loading()) {
      <div class="mkb-state" aria-label="Carregando board" aria-busy="true">
        <div class="mkb-skeleton">
          @for (i of [0, 1, 2]; track i) {
            <div class="mkb-skeleton-col"></div>
          }
        </div>
      </div>
    } @else if (!board()) {
      <div class="mkb-state">
        <span class="mkb-state-title">Nenhum board configurado</span>
        <span class="mkb-state-hint">mos-kanban-board · v{{ version }}</span>
      </div>
    } @else {
      <div
        class="mkb-board"
        [class.mkb-readonly]="readOnly()"
        cdkDropListGroup
        role="region"
        aria-label="Kanban board"
      >
        @if (readOnly()) {
          <span class="mkb-readonly-pill">somente leitura</span>
        }
        <div class="mkb-columns">
          @for (vm of columnVMs(); track vm.column.id) {
            <mos-kanban-column
              [board]="board()!"
              [column]="vm.column"
              [items]="vm.items"
              [cardTemplate]="cardDef()?.template ?? null"
              [readOnly]="readOnly()"
              (cardClick)="itemClick.emit($event)"
              (dropRejected)="moveRejected.emit($event)"
            />
          }
        </div>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
      font-family: var(--mkb-font, var(--font-sans, system-ui, sans-serif));
    }
    .mkb-board {
      position: relative;
      height: 100%;
      background: var(--mkb-surface, var(--color-background, #f6f5f8));
      border-radius: var(--mkb-radius, var(--radius-md, 10px));
    }
    .mkb-columns {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(220px, 320px);
      gap: var(--mkb-gap, 12px);
      height: 100%;
      overflow-x: auto;
      padding: 2px;
      align-items: start;
    }
    .mkb-readonly-pill {
      position: absolute;
      top: -6px;
      right: 8px;
      z-index: 1;
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.4px;
      text-transform: uppercase;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--mkb-warning, #9a6b00);
      color: #fff;
    }
    .mkb-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: 240px;
      height: 100%;
      background: var(--mkb-surface, var(--color-background, #f6f5f8));
      border: 1px solid var(--mkb-border, var(--color-border, #e3e0ea));
      border-radius: var(--mkb-radius, var(--radius-md, 10px));
      color: var(--mkb-muted, var(--color-muted, #6f6a7c));
    }
    .mkb-state-title {
      font-size: 14px;
      font-weight: 500;
    }
    .mkb-error .mkb-state-title {
      color: var(--mkb-danger, #b3261e);
    }
    .mkb-state-hint {
      font-size: 11px;
      opacity: 0.8;
    }
    .mkb-skeleton {
      display: flex;
      gap: var(--mkb-gap, 12px);
    }
    .mkb-skeleton-col {
      width: 220px;
      height: 180px;
      border-radius: var(--mkb-radius, 10px);
      background: var(--mkb-column-bg, #efedf3);
      animation: mkb-pulse 1.2s ease-in-out infinite;
    }
    @keyframes mkb-pulse {
      50% {
        opacity: 0.55;
      }
    }
  `,
})
export class MosKanbanBoard {
  /** Instância criada com createBoard() do core. */
  readonly board = input<KanbanBoard | null>(null);
  readonly loading = input(false);
  readonly error = input<string | null>(null);

  readonly itemClick = output<KanbanItem>();
  /** Espelha o after:move do core (qualquer origem: drag, comando, undo). */
  readonly itemMove = output<MoveEventData>();
  /** Drop recusado pelas regras — gancho para toast/feedback do host. */
  readonly moveRejected = output<KanbanDropRejection>();

  protected readonly version = MKB_VERSION;
  protected readonly cardDef = contentChild(MosKanbanCardDef);

  /** Incrementado a cada mudança do board — invalida os computed. */
  private readonly revision = signal(0);

  constructor() {
    effect((onCleanup) => {
      const board = this.board();
      if (!board) return;
      const offChange = board.subscribe(() => this.revision.update((r) => r + 1));
      const offMove = board.on('after:move', (ev) => this.itemMove.emit(ev));
      onCleanup(() => {
        offChange();
        offMove();
      });
    });
  }

  protected readonly readOnly = computed(() => {
    this.revision();
    return this.board()?.state.readOnly ?? false;
  });

  protected readonly columnVMs = computed<ColumnVM[]>(() => {
    this.revision();
    const board = this.board();
    if (!board) return [];
    return board.columns().map((column) => ({
      column,
      items: board.visibleItemsIn(column.id),
    }));
  });
}
