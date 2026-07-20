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
import {
  KanbanCardActivation,
  KanbanCardContextRequest,
  KanbanDropRejection,
  MosKanbanCell,
} from '../cell/mos-kanban-cell';
import { MosKanbanColumn } from '../column/mos-kanban-column';

interface ColumnVM {
  column: KanbanGroup;
  items: KanbanItem[];
}

interface LaneVM {
  lane: KanbanGroup;
  cells: ColumnVM[];
}

/** Ação de item para o menu contextual (serializável — pode vir da config
 * do host junto com o BoardConfig). */
export interface KanbanItemAction {
  id: string;
  label: string;
  disabled?: boolean;
}

export interface KanbanItemActionEvent {
  item: KanbanItem;
  actionId: string;
}

interface MenuState {
  item: KanbanItem;
  x: number;
  y: number;
}

/**
 * <mos-kanban-board> — raiz da camada visual.
 *
 * Recebe um KanbanBoard do core e o REFLETE: nenhuma regra vive aqui. Dois
 * layouts: colunas (sem lanes) e grade coluna × lane (swimlanes) — nos dois,
 * a unidade de drop é a CÉLULA. A ponte de reatividade é um signal de versão
 * incrementado a cada `change` do board (zoneless-friendly, OnPush).
 */
@Component({
  selector: 'mos-kanban-board',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkDropListGroup, MosKanbanColumn, MosKanbanCell],
  host: {
    '(document:click)': 'closeMenu()',
    '(document:keydown.escape)': 'closeMenu()',
  },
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

        @if (showSearch()) {
          <div class="mkb-search">
            <input
              type="search"
              placeholder="Pesquisar…"
              aria-label="Pesquisar itens do board"
              #search
              (input)="onSearch(search.value)"
            />
          </div>
        }

        @if (laneVMs(); as lanes) {
          <div
            class="mkb-grid-scroll"
            [style.gridTemplateColumns]="gridTemplateColumns()"
          >
            <div class="mkb-grid-corner"></div>
            @for (vm of columnVMs(); track vm.column.id) {
              <header class="mkb-grid-col-header" [attr.data-column-header]="vm.column.id">
                <span class="mkb-col-title">{{ vm.column.title ?? vm.column.id }}</span>
                <span
                  class="mkb-col-count"
                  [class.is-full]="isFull(vm.column)"
                >
                  {{ vm.column.count }}{{ vm.column.limit !== undefined ? ' / ' + vm.column.limit : '' }}
                </span>
              </header>
            }
            @for (laneVM of lanes; track laneVM.lane.id) {
              <div class="mkb-lane-header" [attr.data-lane-header]="laneVM.lane.id">
                <span class="mkb-col-title">{{ laneVM.lane.title ?? laneVM.lane.id }}</span>
                <span class="mkb-col-count" [class.is-full]="isFull(laneVM.lane)">
                  {{ laneVM.lane.count }}{{ laneVM.lane.limit !== undefined ? ' / ' + laneVM.lane.limit : '' }}
                </span>
              </div>
              @for (cell of laneVM.cells; track cell.column.id) {
                <mos-kanban-cell
                  class="mkb-grid-cell"
                  [board]="board()!"
                  [columnId]="cell.column.id"
                  [laneId]="laneVM.lane.id"
                  [items]="cell.items"
                  [cardTemplate]="cardDef()?.template ?? null"
                  [readOnly]="readOnly()"
                  [selection]="selection()"
                  (cardActivate)="onActivate($event)"
                  (cardContext)="onCardContext($event)"
                  (dropRejected)="moveRejected.emit($event)"
                />
              }
            }
          </div>
        } @else {
          <div class="mkb-columns">
            @for (vm of columnVMs(); track vm.column.id) {
              <mos-kanban-column
                [board]="board()!"
                [column]="vm.column"
                [items]="vm.items"
                [cardTemplate]="cardDef()?.template ?? null"
                [readOnly]="readOnly()"
                [selection]="selection()"
                (cardActivate)="onActivate($event)"
                (cardContext)="onCardContext($event)"
                (dropRejected)="moveRejected.emit($event)"
              />
            }
          </div>
        }

        @if (menu(); as m) {
          <div
            class="mkb-menu"
            role="menu"
            [style.left.px]="m.x"
            [style.top.px]="m.y"
            (click)="$event.stopPropagation()"
          >
            @for (action of itemActions(); track action.id) {
              <button
                type="button"
                role="menuitem"
                [disabled]="action.disabled"
                (click)="invoke(m.item, action.id)"
              >
                {{ action.label }}
              </button>
            }
          </div>
        }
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
      display: flex;
      flex-direction: column;
      height: 100%;
      background: var(--mkb-surface, var(--color-background, #f6f5f8));
      border-radius: var(--mkb-radius, var(--radius-md, 10px));
    }
    .mkb-search {
      padding: 2px 2px 10px;

      input {
        width: min(320px, 100%);
        padding: 7px 10px;
        border: 1px solid var(--mkb-border-strong, #c9c4d4);
        border-radius: var(--mkb-radius-sm, 6px);
        font: inherit;
        font-size: 13px;
        background: var(--mkb-card-bg, #fff);
        color: var(--mkb-foreground, #241f33);
      }
      input:focus-visible {
        outline: none;
        border-color: var(--mkb-accent, #5e35b1);
        box-shadow: var(--mkb-focus-ring, 0 0 0 3px rgba(94, 53, 177, 0.35));
      }
    }
    .mkb-columns {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(220px, 320px);
      gap: var(--mkb-gap, 12px);
      flex: 1;
      min-height: 0;
      overflow-x: auto;
      padding: 2px;
      align-items: start;
    }
    /* Grade com swimlanes: 1ª faixa = cabeçalhos de coluna; cada lane ocupa
     * uma linha, com o rótulo da lane na 1ª célula. */
    .mkb-grid-scroll {
      display: grid;
      gap: var(--mkb-gap, 12px);
      flex: 1;
      min-height: 0;
      overflow: auto;
      padding: 2px;
      align-content: start;
    }
    .mkb-grid-corner {
      position: sticky;
      top: 0;
      z-index: 2;
      background: var(--mkb-surface, #f6f5f8);
    }
    .mkb-grid-col-header {
      position: sticky;
      top: 0;
      z-index: 2;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 12px;
      background: var(--mkb-column-bg, #efedf3);
      border: 1px solid var(--mkb-border, #e3e0ea);
      border-radius: var(--mkb-radius-sm, 6px);
    }
    .mkb-lane-header {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 6px;
      padding: 10px;
      background: var(--mkb-column-bg, #efedf3);
      border: 1px solid var(--mkb-border, #e3e0ea);
      border-radius: var(--mkb-radius-sm, 6px);
    }
    .mkb-col-title {
      font-size: 12.5px;
      font-weight: 600;
      letter-spacing: 0.2px;
      color: var(--mkb-foreground, #241f33);
      overflow-wrap: anywhere;
    }
    .mkb-col-count {
      font-size: 11px;
      font-weight: 500;
      padding: 1px 8px;
      border-radius: 999px;
      background: var(--mkb-card-bg, #fff);
      color: var(--mkb-muted, #6f6a7c);
    }
    .mkb-col-count.is-full {
      color: var(--mkb-danger, #b3261e);
    }
    .mkb-grid-cell {
      background: var(--mkb-column-bg, #efedf3);
      border: 1px solid var(--mkb-border, #e3e0ea);
      border-radius: var(--mkb-radius, 10px);
      min-height: 84px;
    }
    .mkb-readonly-pill {
      position: absolute;
      top: -6px;
      right: 8px;
      z-index: 3;
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.4px;
      text-transform: uppercase;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--mkb-warning, #9a6b00);
      color: #fff;
    }
    .mkb-menu {
      position: fixed;
      z-index: 10;
      display: flex;
      flex-direction: column;
      min-width: 160px;
      padding: 4px;
      background: var(--mkb-card-bg, #fff);
      border: 1px solid var(--mkb-border, #e3e0ea);
      border-radius: var(--mkb-radius-sm, 6px);
      box-shadow: 0 8px 24px rgb(0 0 0 / 0.14);

      button {
        padding: 7px 10px;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: var(--mkb-foreground, #241f33);
        font: inherit;
        font-size: 12.5px;
        text-align: left;
        cursor: pointer;
      }
      button:hover:not(:disabled) {
        background: color-mix(in srgb, var(--mkb-accent, #5e35b1) 10%, transparent);
      }
      button:disabled {
        opacity: 0.45;
        cursor: default;
      }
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
  /** Caixa de pesquisa embutida (gerencia o filtro de texto do board,
   * preservando os demais filtros do host). */
  readonly showSearch = input(false);
  /** Ações do menu contextual dos cartões; vazio = sem menu. */
  readonly itemActions = input<KanbanItemAction[]>([]);

  readonly itemClick = output<KanbanItem>();
  /** Espelha o after:move do core (qualquer origem: drag, comando, undo). */
  readonly itemMove = output<MoveEventData>();
  /** Drop recusado pelas regras — gancho para toast/feedback do host. */
  readonly moveRejected = output<KanbanDropRejection>();
  readonly itemAction = output<KanbanItemActionEvent>();

  protected readonly version = MKB_VERSION;
  protected readonly cardDef = contentChild(MosKanbanCardDef);
  protected readonly menu = signal<MenuState | null>(null);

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

  protected readonly selection = computed<readonly string[]>(() => {
    this.revision();
    return this.board()?.state.selection ?? [];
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

  /** null = sem eixo de lanes (layout de colunas). */
  protected readonly laneVMs = computed<LaneVM[] | null>(() => {
    this.revision();
    const board = this.board();
    const lanes = board?.lanes();
    if (!board || !lanes) return null;
    return lanes.map((lane) => ({
      lane,
      cells: board.columns().map((column) => ({
        column,
        items: board.visibleItemsIn(column.id, lane.id),
      })),
    }));
  });

  protected readonly gridTemplateColumns = computed(
    () => `140px repeat(${this.columnVMs().length}, minmax(220px, 1fr))`,
  );

  protected isFull(group: KanbanGroup): boolean {
    return group.limit !== undefined && group.count >= group.limit;
  }

  protected onActivate({ item, toggle }: KanbanCardActivation): void {
    const board = this.board();
    if (board) {
      const current = board.state.selection;
      const itemIds = toggle
        ? current.includes(item.id)
          ? current.filter((id) => id !== item.id)
          : [...current, item.id]
        : [item.id];
      board.execute({ type: 'setSelection', itemIds });
    }
    this.itemClick.emit(item);
  }

  protected onCardContext(request: KanbanCardContextRequest): void {
    if (this.itemActions().length === 0) return;
    const board = this.board();
    if (board && !board.state.selection.includes(request.item.id)) {
      board.execute({ type: 'setSelection', itemIds: [request.item.id] });
    }
    this.menu.set({ item: request.item, x: request.x, y: request.y });
  }

  protected invoke(item: KanbanItem, actionId: string): void {
    this.itemAction.emit({ item, actionId });
    this.menu.set(null);
  }

  protected closeMenu(): void {
    if (this.menu()) this.menu.set(null);
  }

  protected onSearch(text: string): void {
    const board = this.board();
    if (!board) return;
    const others = board.state.filters.filter((f) => !('text' in f));
    const trimmed = text.trim();
    board.execute({
      type: 'setFilters',
      filters: trimmed ? [...others, { text: trimmed }] : [...others],
    });
  }
}
