import { CdkDropListGroup } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  KanbanAxis,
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
  KanbanCardKeyEvent,
  KanbanDropRejection,
  MosKanbanCell,
} from '../cell/mos-kanban-cell';
import { MosKanbanColumn } from '../column/mos-kanban-column';
import { executeDrop } from '../drag/drag-controller';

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

        <div class="mkb-sr-only" aria-live="polite">{{ announcement() }}</div>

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
          <div class="mkb-grid">
            <div class="mkb-grid-inner">
              <div class="mkb-grid-head">
                <div class="mkb-grid-corner"></div>
                <div class="mkb-grid-head-cols">
                  @for (vm of columnVMs(); track vm.column.id) {
                    <header
                      class="mkb-grid-col-header"
                      [class.mkb-col-accented]="!!colColor(vm.column)"
                      [class.mkb-drop-before]="dropHint('columns', vm.column.id)"
                      [style.--mkb-col-accent]="colColor(vm.column)"
                      [attr.tabindex]="columnsReorderable() ? 0 : null"
                      [attr.data-column-header]="vm.column.id"
                      [attr.draggable]="columnsReorderable() && !readOnly() ? true : null"
                      [attr.aria-keyshortcuts]="columnsReorderable() ? 'Control+ArrowLeft Control+ArrowRight' : null"
                      (keydown)="onColumnHeaderKeydown(vm.column.id, $event)"
                      (dragstart)="onGroupDragStart('columns', vm.column.id, $event)"
                      (dragover)="onGroupDragOver('columns', vm.column.id, $event)"
                      (drop)="onGroupDrop('columns', vm.column.id, $event)"
                      (dragend)="onGroupDragEnd()"
                    >
                      @if (columnsReorderable()) {
                        <span class="mkb-col-grip" aria-hidden="true">⠿</span>
                      }
                      <span class="mkb-col-title">{{ vm.column.title ?? vm.column.id }}</span>
                      <span class="mkb-col-count" [class.is-full]="isFull(vm.column)">
                        {{ vm.column.count }}{{ vm.column.limit !== undefined ? ' / ' + vm.column.limit : '' }}
                      </span>
                    </header>
                  }
                </div>
              </div>

              <div class="mkb-lanes">
                @for (laneVM of lanes; track laneVM.lane.id) {
                  <div class="mkb-lane-row">
                    <div
                      class="mkb-lane-header"
                      [class.mkb-drop-before]="dropHint('lanes', laneVM.lane.id)"
                      [attr.tabindex]="lanesReorderable() ? 0 : null"
                      [attr.data-lane-header]="laneVM.lane.id"
                      [attr.draggable]="lanesReorderable() && !readOnly() ? true : null"
                      [attr.aria-keyshortcuts]="lanesReorderable() ? 'Control+ArrowUp Control+ArrowDown' : null"
                      (keydown)="onLaneHeaderKeydown(laneVM.lane.id, $event)"
                      (dragstart)="onGroupDragStart('lanes', laneVM.lane.id, $event)"
                      (dragover)="onGroupDragOver('lanes', laneVM.lane.id, $event)"
                      (drop)="onGroupDrop('lanes', laneVM.lane.id, $event)"
                      (dragend)="onGroupDragEnd()"
                    >
                      @if (lanesReorderable()) {
                        <span class="mkb-col-grip" aria-hidden="true">⠿</span>
                      }
                      <span class="mkb-col-title">{{ laneVM.lane.title ?? laneVM.lane.id }}</span>
                      <span class="mkb-col-count" [class.is-full]="isFull(laneVM.lane)">
                        {{ laneVM.lane.count }}{{ laneVM.lane.limit !== undefined ? ' / ' + laneVM.lane.limit : '' }}
                      </span>
                    </div>
                    <div class="mkb-lane-cells">
                      @for (cell of laneVM.cells; track cell.column.id) {
                        <mos-kanban-cell
                          class="mkb-grid-cell"
                          [board]="board()!"
                          [columnId]="cell.column.id"
                          [laneId]="laneVM.lane.id"
                          [items]="cell.items"
                          [cardTemplate]="cardDef()?.template ?? null"
                          [cardConfig]="cardConfig()"
                          [readOnly]="readOnly()"
                          [selection]="selection()"
                          (cardActivate)="onActivate($event)"
                          (cardContext)="onCardContext($event)"
                          (cardKey)="onCardKey($event)"
                          (cardAction)="itemAction.emit($event)"
                          (dropRejected)="onDropRejected($event)"
                        />
                      }
                    </div>
                  </div>
                }
              </div>
            </div>
          </div>
        } @else {
          <div class="mkb-columns">
            @for (vm of columnVMs(); track vm.column.id) {
              <mos-kanban-column
                [class.mkb-drop-before]="dropHint('columns', vm.column.id)"
                [board]="board()!"
                [column]="vm.column"
                [items]="vm.items"
                [cardTemplate]="cardDef()?.template ?? null"
                [cardConfig]="cardConfig()"
                [readOnly]="readOnly()"
                [reorderable]="columnsReorderable() && !readOnly()"
                [selection]="selection()"
                (cardActivate)="onActivate($event)"
                (cardContext)="onCardContext($event)"
                (cardKey)="onCardKey($event)"
                (cardAction)="itemAction.emit($event)"
                (reorderKey)="onColumnReorderKey(vm.column.id, $event)"
                (headerDragStart)="onGroupDragStart('columns', vm.column.id, $event)"
                (headerDragOver)="onGroupDragOver('columns', vm.column.id, $event)"
                (headerDrop)="onGroupDrop('columns', vm.column.id, $event)"
                (headerDragEnd)="onGroupDragEnd()"
                (dropRejected)="onDropRejected($event)"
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
      display: flex;
      gap: var(--mkb-gap, 12px);
      flex: 1;
      min-height: 0;
      overflow-x: auto;
      padding: 2px;
      align-items: start;
    }
    .mkb-columns > mos-kanban-column {
      flex: 0 0 clamp(220px, 26vw, 320px);
      max-height: 100%;
    }
    /* Grade com swimlanes (flex): faixa de cabeçalhos em cima; cada lane é uma
     * linha (rótulo + células). Larguras fixas alinham cabeçalho e células; o
     * inner rola horizontalmente como um todo. */
    .mkb-grid {
      flex: 1;
      min-height: 0;
      overflow: auto;
      padding: 2px;
    }
    .mkb-grid-inner {
      display: flex;
      flex-direction: column;
      gap: var(--mkb-gap, 12px);
      width: max-content;
      min-width: 100%;
    }
    .mkb-grid-head,
    .mkb-lane-row {
      display: flex;
      gap: var(--mkb-gap, 12px);
      align-items: stretch;
    }
    .mkb-grid-head {
      position: sticky;
      top: 0;
      z-index: 2;
    }
    .mkb-grid-head-cols,
    .mkb-lane-cells {
      display: flex;
      gap: var(--mkb-gap, 12px);
    }
    .mkb-grid-corner,
    .mkb-lane-header {
      flex: 0 0 140px;
    }
    .mkb-grid-col-header,
    .mkb-grid-cell {
      flex: 0 0 260px;
      box-sizing: border-box;
    }
    .mkb-grid-corner {
      background: var(--mkb-surface, #f6f5f8);
    }
    .mkb-grid-col-header {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      background: var(--mkb-column-bg, #efedf3);
      border: 1px solid var(--mkb-border, #e3e0ea);
      border-radius: var(--mkb-radius-sm, 6px);
    }
    .mkb-grid-col-header .mkb-col-title {
      flex: 1;
    }
    .mkb-grid-col-header[tabindex]:focus-visible,
    .mkb-lane-header[tabindex]:focus-visible {
      outline: none;
      box-shadow: var(--mkb-focus-ring, 0 0 0 3px rgba(94, 53, 177, 0.35));
    }
    .mkb-grid-col-header.mkb-col-accented {
      background: color-mix(in srgb, var(--mkb-col-accent) 16%, transparent);
      border-top: 3px solid var(--mkb-col-accent);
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
    .mkb-col-grip {
      cursor: grab;
      color: var(--mkb-muted, #6f6a7c);
      font-size: 12px;
      line-height: 1;
      user-select: none;
    }
    .mkb-col-grip:active {
      cursor: grabbing;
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
    /* indicador de destino do reorder nativo (cabeçalho de coluna/lane) */
    .mkb-drop-before {
      position: relative;
    }
    .mkb-drop-before::before {
      content: '';
      position: absolute;
      inset-block: 0;
      inset-inline-start: -6px;
      width: 3px;
      border-radius: 3px;
      background: var(--mkb-accent, #5e35b1);
    }
    .mkb-lane-header.mkb-drop-before::before,
    mos-kanban-column.mkb-drop-before::before {
      inset-inline: 0;
      inset-block-start: -6px;
      width: auto;
      height: 3px;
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
    /* visível só para leitores de tela */
    .mkb-sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      padding: 0;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
      border: 0;
    }
    @media (prefers-reduced-motion: reduce) {
      .mkb-skeleton-col {
        animation: none;
      }
    }
    /* telas estreitas: coluna ~ largura da tela (navega por "páginas") e
     * rótulo de lane mais curto */
    @media (max-width: 540px) {
      .mkb-columns > mos-kanban-column {
        flex: 0 0 78vw;
      }
      .mkb-search input {
        width: 100%;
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
  /** Mensagem do aria-live (movimentos por teclado e recusas). */
  protected readonly announcement = signal('');
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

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

  /** Modelo declarativo do cartão (da config do board); null = cartão default. */
  protected readonly cardConfig = computed(() => this.board()?.cardConfig ?? null);

  protected readonly columnsReorderable = computed(() => {
    this.revision();
    return this.board()?.isReorderable('columns') ?? false;
  });
  protected readonly lanesReorderable = computed(() => {
    this.revision();
    return this.board()?.isReorderable('lanes') ?? false;
  });

  protected isFull(group: KanbanGroup): boolean {
    return group.limit !== undefined && group.count >= group.limit;
  }

  /** Cor de group.meta.color (cabeçalhos de coluna da grade com swimlanes). */
  protected colColor(group: KanbanGroup): string | null {
    const c = group.meta?.['color'];
    return typeof c === 'string' ? c : null;
  }

  // ---- Reordenação de colunas/lanes (HTML5 DnD isolado + teclado) -----------
  // O reorder usa DnD NATIVO nos cabeçalhos, deliberadamente separado do CDK
  // que move os cartões: a lista de reorder é ancestral das células no DOM, e
  // pô-las no mesmo mecanismo confunde a detecção de alvo do CDK.

  private readonly dragging = signal<{ axis: KanbanAxis; id: string } | null>(null);
  private readonly dropOver = signal<string | null>(null);

  /** Realce "vai cair aqui" no alvo durante o arraste nativo. */
  protected dropHint(axis: KanbanAxis, id: string): boolean {
    const d = this.dragging();
    return d?.axis === axis && this.dropOver() === id && d.id !== id;
  }

  protected onGroupDragStart(axis: KanbanAxis, id: string, event: DragEvent): void {
    this.dragging.set({ axis, id });
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', id); // Firefox exige payload
    }
  }

  protected onGroupDragOver(axis: KanbanAxis, id: string, event: DragEvent): void {
    const d = this.dragging();
    if (!d || d.axis !== axis) return;
    event.preventDefault(); // habilita o drop
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    if (this.dropOver() !== id) this.dropOver.set(id);
  }

  protected onGroupDrop(axis: KanbanAxis, targetId: string, event: DragEvent): void {
    event.preventDefault();
    const d = this.dragging();
    this.onGroupDragEnd();
    if (!d || d.axis !== axis || d.id === targetId) return;

    const board = this.board();
    if (!board) return;
    const order = axis === 'columns' ? board.state.columnOrder : board.state.laneOrder;
    // "solta antes do alvo": índice do alvo na ordem SEM o item arrastado
    const without = order.filter((x) => x !== d.id);
    const to = without.indexOf(targetId);
    if (to !== -1) this.moveGroup(axis, d.id, to);
  }

  protected onGroupDragEnd(): void {
    this.dragging.set(null);
    this.dropOver.set(null);
  }

  /** Ctrl+←/→ na coluna (layout de colunas, via componente). */
  protected onColumnReorderKey(id: string, dir: 'left' | 'right'): void {
    this.nudgeGroup('columns', id, dir === 'left' ? -1 : 1);
  }

  protected onColumnHeaderKeydown(id: string, event: KeyboardEvent): void {
    if (!this.columnsReorderable() || !(event.ctrlKey || event.metaKey)) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.nudgeGroup('columns', id, -1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.nudgeGroup('columns', id, 1);
    }
  }

  protected onLaneHeaderKeydown(id: string, event: KeyboardEvent): void {
    if (!this.lanesReorderable() || !(event.ctrlKey || event.metaKey)) return;
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.nudgeGroup('lanes', id, -1);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.nudgeGroup('lanes', id, 1);
    }
  }

  private nudgeGroup(axis: KanbanAxis, id: string, delta: number): void {
    const board = this.board();
    if (!board) return;
    const order = axis === 'columns' ? board.state.columnOrder : board.state.laneOrder;
    const from = order.indexOf(id);
    if (from === -1) return;
    this.moveGroup(axis, id, from + delta, true);
  }

  private moveGroup(
    axis: KanbanAxis,
    groupId: string,
    index: number,
    refocusHeader = false,
  ): void {
    const board = this.board();
    if (!board) return;
    const result = board.execute({ type: 'moveGroup', axis, groupId, index });
    const label = axis === 'columns' ? 'Coluna' : 'Lane';
    if (result.ok) {
      this.announce(`${label} ${groupId} reposicionada`);
      if (refocusHeader) this.focusHeaderSoon(axis, groupId);
    } else {
      this.announce(`Reordenação recusada: ${result.reason}`);
    }
  }

  private focusHeaderSoon(axis: KanbanAxis, groupId: string): void {
    const attr = axis === 'columns' ? 'data-column-header' : 'data-lane-header';
    setTimeout(() => {
      const nodes = this.elementRef.nativeElement.querySelectorAll<HTMLElement>(
        `[${attr}]`,
      );
      for (const el of Array.from(nodes)) {
        if (el.getAttribute(attr) === groupId) {
          el.focus();
          return;
        }
      }
    });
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
    // foco no primeiro item do menu depois de renderizar
    setTimeout(() =>
      this.elementRef.nativeElement
        .querySelector<HTMLElement>('.mkb-menu button:not(:disabled)')
        ?.focus(),
    );
  }

  protected invoke(item: KanbanItem, actionId: string): void {
    this.itemAction.emit({ item, actionId });
    this.closeMenu();
  }

  protected closeMenu(): void {
    const open = this.menu();
    if (!open) return;
    this.menu.set(null);
    this.focusCardSoon(open.item.id); // devolve o foco ao cartão
  }

  // ---- Teclado (DnD acessível) ---------------------------------------------

  /** Setas navegam o foco entre cartões; Ctrl+setas MOVEM o cartão
   * (Ctrl+Shift+↑/↓ move entre lanes). Mesmo caminho de comando do mouse. */
  protected onCardKey(ev: KanbanCardKeyEvent): void {
    const board = this.board();
    const loc = this.locate(ev.item.id);
    if (!board || !loc) return;
    if (ev.ctrl) this.moveByKey(board, ev, loc);
    else this.focusByKey(ev, loc);
  }

  protected onDropRejected(rejection: KanbanDropRejection): void {
    this.announce(`Movimento recusado: ${rejection.reason}`);
    this.moveRejected.emit(rejection);
  }

  /** Localiza o cartão nas VMs atuais (índices de coluna/lane + posição
   * visível na célula). */
  private locate(
    itemId: string,
  ): { colIdx: number; laneIdx: number; visIdx: number } | null {
    const lanes = this.laneVMs();
    if (lanes) {
      for (let l = 0; l < lanes.length; l++) {
        const cells = lanes[l]!.cells;
        for (let c = 0; c < cells.length; c++) {
          const i = cells[c]!.items.findIndex((it) => it.id === itemId);
          if (i !== -1) return { colIdx: c, laneIdx: l, visIdx: i };
        }
      }
      return null;
    }
    const cols = this.columnVMs();
    for (let c = 0; c < cols.length; c++) {
      const i = cols[c]!.items.findIndex((it) => it.id === itemId);
      if (i !== -1) return { colIdx: c, laneIdx: -1, visIdx: i };
    }
    return null;
  }

  private cellItems(colIdx: number, laneIdx: number): KanbanItem[] {
    const lanes = this.laneVMs();
    return (
      (lanes ? lanes[laneIdx]?.cells[colIdx] : this.columnVMs()[colIdx])?.items ?? []
    );
  }

  private focusByKey(
    ev: KanbanCardKeyEvent,
    loc: { colIdx: number; laneIdx: number; visIdx: number },
  ): void {
    let target: KanbanItem | undefined;
    if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
      const delta = ev.key === 'ArrowDown' ? 1 : -1;
      target = this.cellItems(loc.colIdx, loc.laneIdx)[loc.visIdx + delta];
    } else {
      const dir = ev.key === 'ArrowRight' ? 1 : -1;
      const count = this.columnVMs().length;
      for (let c = loc.colIdx + dir; c >= 0 && c < count; c += dir) {
        const items = this.cellItems(c, loc.laneIdx);
        if (items.length) {
          target = items[Math.min(loc.visIdx, items.length - 1)];
          break;
        }
      }
    }
    if (target) this.focusCard(target.id);
  }

  private moveByKey(
    board: KanbanBoard,
    ev: KanbanCardKeyEvent,
    loc: { colIdx: number; laneIdx: number; visIdx: number },
  ): void {
    const lanes = this.laneVMs();
    const column = this.columnVMs()[loc.colIdx]!.column;
    const laneId = lanes ? lanes[loc.laneIdx]!.lane.id : undefined;
    const vertical = ev.key === 'ArrowUp' || ev.key === 'ArrowDown';
    const down = ev.key === 'ArrowDown';

    let targetColumn = column;
    let targetLaneId = laneId;
    let visibleIndex = Number.MAX_SAFE_INTEGER; // default: fim da célula
    let destination: string;

    if (vertical && ev.shift && lanes) {
      const targetLane = lanes[loc.laneIdx + (down ? 1 : -1)];
      if (!targetLane) return;
      targetLaneId = targetLane.lane.id;
      destination = `${column.title ?? column.id} · ${targetLane.lane.title ?? targetLane.lane.id}`;
    } else if (vertical) {
      const items = this.cellItems(loc.colIdx, loc.laneIdx);
      const targetVis = loc.visIdx + (down ? 1 : -1);
      if (targetVis < 0 || targetVis >= items.length) return;
      visibleIndex = targetVis;
      destination = `posição ${targetVis + 1}`;
    } else {
      const neighbor =
        this.columnVMs()[loc.colIdx + (ev.key === 'ArrowRight' ? 1 : -1)]?.column;
      if (!neighbor) return;
      targetColumn = neighbor;
      destination = neighbor.title ?? neighbor.id;
    }

    const result = executeDrop(
      board,
      ev.item.id,
      targetColumn.id,
      visibleIndex,
      targetLaneId,
    );
    if (result.ok) {
      const label = (this.getTitle(ev.item) ?? ev.item.id) as string;
      this.announce(`${label} movido para ${destination}`);
      this.focusCardSoon(ev.item.id);
    } else {
      this.announce(`Movimento recusado: ${result.reason}`);
      this.moveRejected.emit({
        itemId: ev.item.id,
        columnId: targetColumn.id,
        laneId: targetLaneId,
        reason: result.reason,
      });
      this.focusCardSoon(ev.item.id);
    }
  }

  private getTitle(item: KanbanItem): string | undefined {
    const title = item['title'];
    return typeof title === 'string' && title !== '' ? title : undefined;
  }

  private announce(message: string): void {
    this.announcement.set(message);
  }

  private focusCard(id: string): void {
    // comparação via dataset (CSS.escape não existe em todo ambiente)
    const cards =
      this.elementRef.nativeElement.querySelectorAll<HTMLElement>('[data-item]');
    for (const el of Array.from(cards)) {
      if (el.dataset['item'] === id) {
        el.focus();
        return;
      }
    }
  }

  /** Após um movimento o DOM re-renderiza — refoca no próximo tick. */
  private focusCardSoon(id: string): void {
    setTimeout(() => this.focusCard(id));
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
