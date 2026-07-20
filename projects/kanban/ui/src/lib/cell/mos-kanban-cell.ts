import {
  CdkDrag,
  CdkDragDrop,
  CdkDragPlaceholder,
  CdkDropList,
} from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
  TemplateRef,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

import { KanbanBoard, KanbanItem } from '@mosaicoo/kanban/core';

import { KanbanCardContext } from '../card/kanban-card-def';
import { MosKanbanCard } from '../card/mos-kanban-card';
import { canEnterCell, executeDrop } from '../drag/drag-controller';

export interface KanbanDropRejection {
  itemId: string;
  columnId: string;
  laneId?: string;
  reason: string;
}

/** Ativação de cartão (clique/Enter); ctrl/meta pedem toggle de seleção. */
export interface KanbanCardActivation {
  item: KanbanItem;
  toggle: boolean;
}

/** Pedido de menu contextual sobre um cartão. */
export interface KanbanCardContextRequest {
  item: KanbanItem;
  x: number;
  y: number;
}

/**
 * Uma CÉLULA do board (coluna × lane; sem lanes, a coluna inteira): drop list
 * do CDK + cartões. É a unidade de drop — toda decisão de movimento é
 * delegada ao core via drag-controller (preview == commit).
 */
@Component({
  selector: 'mos-kanban-cell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkDropList, CdkDrag, CdkDragPlaceholder, NgTemplateOutlet, MosKanbanCard],
  template: `
    <div
      class="mkb-cell-body"
      cdkDropList
      [cdkDropListDisabled]="readOnly()"
      [cdkDropListEnterPredicate]="enterPredicate"
      (cdkDropListDropped)="onDrop($event)"
      role="list"
      [attr.aria-label]="label()"
      [attr.data-column]="columnId()"
      [attr.data-lane]="laneId() ?? null"
    >
      @for (item of items(); track item.id) {
        <div
          class="mkb-card"
          cdkDrag
          [cdkDragData]="item.id"
          [cdkDragDisabled]="readOnly()"
          role="listitem"
          tabindex="0"
          [class.is-selected]="selection().includes(item.id)"
          [attr.data-item]="item.id"
          [attr.aria-selected]="selection().includes(item.id)"
          (click)="activate(item, $event)"
          (keydown.enter)="activate(item, $event)"
          (contextmenu)="onContextMenu(item, $event)"
        >
          <div class="mkb-card-placeholder" *cdkDragPlaceholder></div>
          @if (cardTemplate(); as tpl) {
            <ng-container *ngTemplateOutlet="tpl; context: { $implicit: item }" />
          } @else {
            <mos-kanban-card [item]="item" />
          }
        </div>
      } @empty {
        <div class="mkb-cell-empty">Solte itens aqui</div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .mkb-cell-body {
      display: flex;
      flex-direction: column;
      gap: var(--mkb-card-gap, 8px);
      padding: 4px 8px 10px;
      overflow-y: auto;
      min-height: 60px;
      height: 100%;
    }
    .mkb-card {
      background: var(--mkb-card-bg, var(--color-panel, #fff));
      border: 1px solid var(--mkb-border, var(--color-border, #e3e0ea));
      border-radius: var(--mkb-radius-sm, var(--radius-sm, 6px));
      padding: var(--mkb-card-padding, 10px 12px);
      cursor: grab;
      transition: box-shadow var(--mkb-dur, 150ms) var(--mkb-ease, ease),
        border-color var(--mkb-dur, 150ms) var(--mkb-ease, ease);
    }
    .mkb-card.is-selected {
      border-color: var(--mkb-accent, #5e35b1);
      box-shadow: 0 0 0 1px var(--mkb-accent, #5e35b1);
    }
    .mkb-card:focus-visible {
      outline: none;
      box-shadow: var(--mkb-focus-ring, 0 0 0 3px rgba(94, 53, 177, 0.35));
    }
    .mkb-card.cdk-drag-dragging {
      cursor: grabbing;
    }
    .mkb-card-placeholder {
      min-height: 38px;
      border: 1px dashed var(--mkb-accent, #5e35b1);
      border-radius: var(--mkb-radius-sm, 6px);
      background: color-mix(in srgb, var(--mkb-accent, #5e35b1) 8%, transparent);
    }
    .mkb-cell-empty {
      padding: 14px 8px;
      text-align: center;
      font-size: 11.5px;
      color: var(--mkb-muted, var(--color-muted, #6f6a7c));
      border: 1px dashed var(--mkb-border-strong, #c9c4d4);
      border-radius: var(--mkb-radius-sm, 6px);
    }
    :host-context(.mkb-readonly) .mkb-card {
      cursor: default;
    }
  `,
})
export class MosKanbanCell {
  readonly board = input.required<KanbanBoard>();
  readonly columnId = input.required<string>();
  readonly laneId = input<string | undefined>(undefined);
  readonly items = input.required<KanbanItem[]>();
  readonly cardTemplate = input<TemplateRef<KanbanCardContext> | null>(null);
  readonly readOnly = input(false);
  readonly selection = input<readonly string[]>([]);

  readonly cardActivate = output<KanbanCardActivation>();
  readonly cardContext = output<KanbanCardContextRequest>();
  readonly dropRejected = output<KanbanDropRejection>();

  protected label(): string {
    const lane = this.laneId();
    return lane ? `${this.columnId()} · ${lane}` : this.columnId();
  }

  /** O CDK pergunta se o item pode ENTRAR — a resposta vem do core. */
  protected readonly enterPredicate = (drag: CdkDrag<string>): boolean =>
    canEnterCell(this.board(), drag.data, this.columnId(), this.laneId());

  protected onDrop(event: CdkDragDrop<unknown, unknown, string>): void {
    const itemId = event.item.data;
    if (
      event.previousContainer === event.container &&
      event.previousIndex === event.currentIndex
    ) {
      return; // soltou onde estava
    }
    const result = executeDrop(
      this.board(),
      itemId,
      this.columnId(),
      event.currentIndex,
      this.laneId(),
    );
    if (!result.ok) {
      this.dropRejected.emit({
        itemId,
        columnId: this.columnId(),
        laneId: this.laneId(),
        reason: result.reason,
      });
    }
  }

  protected activate(item: KanbanItem, event: Event): void {
    const toggle =
      event instanceof MouseEvent && (event.ctrlKey || event.metaKey);
    this.cardActivate.emit({ item, toggle });
  }

  protected onContextMenu(item: KanbanItem, event: Event): void {
    const mouse = event as MouseEvent;
    event.preventDefault();
    this.cardContext.emit({ item, x: mouse.clientX, y: mouse.clientY });
  }
}
