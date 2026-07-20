import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  TemplateRef,
} from '@angular/core';

import {
  KanbanBoard,
  KanbanCardConfig,
  KanbanGroup,
  KanbanItem,
} from '@mosaicoo/kanban/core';

import { KanbanCardContext } from '../card/kanban-card-def';
import {
  KanbanBlockActionEvent,
  KanbanEntryActionEvent,
  KanbanEntryCheckEvent,
  KanbanEntryMoveRequest,
} from '../card/mos-kanban-card-blocks';
import { KanbanDragLifecycle } from '../drag/drag-controller';
import {
  KanbanCardActivation,
  KanbanCardContextRequest,
  KanbanCardKeyEvent,
  KanbanDropRejection,
  MosKanbanCell,
} from '../cell/mos-kanban-cell';

/** Uma coluna do board SEM lanes: cabeçalho (título/contagem/WIP) + uma única
 * célula ocupando a coluna inteira. Com lanes, o board monta a grade de
 * células diretamente. */
@Component({
  selector: 'mos-kanban-column',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MosKanbanCell],
  template: `
    <header
      class="mkb-col-header"
      [class.mkb-col-accented]="!!color()"
      [class.mkb-col-reorderable]="reorderable()"
      [attr.tabindex]="reorderable() ? 0 : null"
      [attr.data-column-header]="column().id"
      [attr.role]="reorderable() ? 'button' : null"
      [attr.aria-label]="reorderable() ? 'Coluna ' + (column().title ?? column().id) + ' — Ctrl+setas para reordenar' : null"
      [attr.aria-keyshortcuts]="reorderable() ? 'Control+ArrowLeft Control+ArrowRight' : null"
      (keydown)="onHeaderKeydown($event)"
    >
      <!-- alça CDK projetada pelo board: o cdkDragHandle precisa ser
           conteúdo do MESMO cdkDrag (aplicado no host deste componente) -->
      <ng-content select="[mkbColHandle]" />
      <span class="mkb-col-title">{{ column().title ?? column().id }}</span>
      <span
        class="mkb-col-count"
        [class.is-full]="isFull()"
        [attr.title]="isFull() ? 'Limite de itens atingido' : null"
      >
        {{ column().count }}{{ column().limit !== undefined ? ' / ' + column().limit : '' }}
      </span>
    </header>

    <mos-kanban-cell
      class="mkb-col-cell"
      [board]="board()"
      [columnId]="column().id"
      [items]="items()"
      [cardTemplate]="cardTemplate()"
      [cardConfig]="cardConfig()"
      [readOnly]="readOnly()"
      [selection]="selection()"
      [connectedTo]="connectedTo()"
      [allCardIds]="allCardIds()"
      (cardActivate)="cardActivate.emit($event)"
      (cardContext)="cardContext.emit($event)"
      (cardKey)="cardKey.emit($event)"
      (cardAction)="cardAction.emit($event)"
      (entryCheck)="entryCheck.emit($event)"
      (entryAction)="entryAction.emit($event)"
      (entryMove)="entryMove.emit($event)"
      (lifecycle)="lifecycle.emit($event)"
      (dropRejected)="dropRejected.emit($event)"
    />
  `,
  host: { '[style.--mkb-col-accent]': 'color()' },
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-width: 0;
      max-height: 100%;
      background: var(--mkb-column-bg, var(--color-surface, #efedf3));
      border: 1px solid var(--mkb-border, var(--color-border, #e3e0ea));
      border-radius: var(--mkb-radius, var(--radius-md, 10px));
    }
    .mkb-col-header {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: var(--mkb-header-padding, 10px 12px);
    }
    .mkb-col-header .mkb-col-title {
      flex: 1;
    }
    .mkb-col-header:focus-visible {
      outline: none;
      box-shadow: var(--mkb-focus-ring, 0 0 0 3px rgba(94, 53, 177, 0.35));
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
    /* meta.color da coluna: cabeçalho tingido + barra de topo (referência) */
    .mkb-col-header.mkb-col-accented {
      background: color-mix(in srgb, var(--mkb-col-accent) 16%, transparent);
      border-top: 3px solid var(--mkb-col-accent);
      border-radius: var(--mkb-radius, 10px) var(--mkb-radius, 10px) 0 0;
    }
    .mkb-col-title {
      font-size: 12.5px;
      font-weight: 600;
      letter-spacing: 0.2px;
      color: var(--mkb-foreground, var(--color-foreground, #241f33));
    }
    .mkb-col-count {
      font-size: 11px;
      font-weight: 500;
      padding: 1px 8px;
      border-radius: 999px;
      background: var(--mkb-card-bg, var(--color-panel, #fff));
      color: var(--mkb-muted, var(--color-muted, #6f6a7c));
    }
    .mkb-col-count.is-full {
      color: var(--mkb-danger, #b3261e);
    }
    .mkb-col-cell {
      flex: 1;
      min-height: 0;
    }
  `,
})
export class MosKanbanColumn {
  readonly board = input.required<KanbanBoard>();
  readonly column = input.required<KanbanGroup>();
  readonly items = input.required<KanbanItem[]>();
  readonly cardTemplate = input<TemplateRef<KanbanCardContext> | null>(null);
  readonly cardConfig = input<KanbanCardConfig | null>(null);
  readonly readOnly = input(false);
  readonly reorderable = input(false);
  readonly selection = input<readonly string[]>([]);
  /** Ids das drop lists de células conectadas (repasse para a célula). */
  readonly connectedTo = input<string[]>([]);
  readonly allCardIds = input<string[]>([]);

  readonly cardActivate = output<KanbanCardActivation>();
  readonly cardContext = output<KanbanCardContextRequest>();
  readonly cardKey = output<KanbanCardKeyEvent>();
  readonly cardAction = output<KanbanBlockActionEvent>();
  readonly entryCheck = output<KanbanEntryCheckEvent>();
  readonly entryAction = output<KanbanEntryActionEvent>();
  readonly entryMove = output<KanbanEntryMoveRequest>();
  readonly lifecycle = output<KanbanDragLifecycle>();
  readonly dropRejected = output<KanbanDropRejection>();
  /** Ctrl+←/→ no cabeçalho: pedido de reordenação (o board executa). */
  readonly reorderKey = output<'left' | 'right'>();

  protected readonly isFull = computed(() => {
    const { count, limit } = this.column();
    return limit !== undefined && count >= limit;
  });

  /** Cor do cabeçalho vinda de group.meta.color (a lib não interpreta meta
   * além disto). */
  protected readonly color = computed(() => {
    const c = this.column().meta?.['color'];
    return typeof c === 'string' ? c : null;
  });

  protected onHeaderKeydown(event: KeyboardEvent): void {
    if (!this.reorderable() || !(event.ctrlKey || event.metaKey)) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.reorderKey.emit('left');
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.reorderKey.emit('right');
    }
  }
}
