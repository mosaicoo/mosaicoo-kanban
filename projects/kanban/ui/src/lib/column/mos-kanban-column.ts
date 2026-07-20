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
import { KanbanBlockActionEvent } from '../card/mos-kanban-card-blocks';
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
    <header class="mkb-col-header" [class.mkb-col-accented]="!!color()">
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
      (cardActivate)="cardActivate.emit($event)"
      (cardContext)="cardContext.emit($event)"
      (cardKey)="cardKey.emit($event)"
      (cardAction)="cardAction.emit($event)"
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
      justify-content: space-between;
      gap: 8px;
      padding: 10px 12px;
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
  readonly selection = input<readonly string[]>([]);

  readonly cardActivate = output<KanbanCardActivation>();
  readonly cardContext = output<KanbanCardContextRequest>();
  readonly cardKey = output<KanbanCardKeyEvent>();
  readonly cardAction = output<KanbanBlockActionEvent>();
  readonly dropRejected = output<KanbanDropRejection>();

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
}
