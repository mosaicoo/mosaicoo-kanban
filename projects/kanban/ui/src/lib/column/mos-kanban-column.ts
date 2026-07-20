import {
  CdkDrag,
  CdkDragDrop,
  CdkDragPlaceholder,
  CdkDropList,
} from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  TemplateRef,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

import { KanbanBoard, KanbanGroup, KanbanItem } from '@mosaicoo/kanban/core';

import { KanbanCardContext } from '../card/kanban-card-def';
import { MosKanbanCard } from '../card/mos-kanban-card';
import { canEnterColumn, executeDrop } from '../drag/drag-controller';

export interface KanbanDropRejection {
  itemId: string;
  columnId: string;
  reason: string;
}

/** Uma coluna do board: cabeçalho (título/contagem/WIP) + lista de cartões
 * com drop list do CDK. Toda decisão de movimento é delegada ao core via
 * drag-controller (preview == commit). */
@Component({
  selector: 'mos-kanban-column',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkDropList, CdkDrag, CdkDragPlaceholder, NgTemplateOutlet, MosKanbanCard],
  template: `
    <header class="mkb-col-header">
      <span class="mkb-col-title">{{ column().title ?? column().id }}</span>
      <span
        class="mkb-col-count"
        [class.is-full]="isFull()"
        [attr.title]="isFull() ? 'Limite de itens atingido' : null"
      >
        {{ column().count }}{{ column().limit !== undefined ? ' / ' + column().limit : '' }}
      </span>
    </header>

    <div
      class="mkb-col-body"
      cdkDropList
      [cdkDropListData]="column().id"
      [cdkDropListDisabled]="readOnly()"
      [cdkDropListEnterPredicate]="enterPredicate"
      (cdkDropListDropped)="onDrop($event)"
      role="list"
      [attr.aria-label]="column().title ?? column().id"
      [attr.data-column]="column().id"
    >
      @for (item of items(); track item.id) {
        <div
          class="mkb-card"
          cdkDrag
          [cdkDragData]="item.id"
          [cdkDragDisabled]="readOnly()"
          role="listitem"
          tabindex="0"
          [attr.data-item]="item.id"
          (click)="cardClick.emit(item)"
          (keydown.enter)="cardClick.emit(item)"
        >
          <div class="mkb-card-placeholder" *cdkDragPlaceholder></div>
          @if (cardTemplate(); as tpl) {
            <ng-container *ngTemplateOutlet="tpl; context: contextFor(item)" />
          } @else {
            <mos-kanban-card [item]="item" />
          }
        </div>
      } @empty {
        <div class="mkb-col-empty">Solte itens aqui</div>
      }
    </div>
  `,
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
    .mkb-col-body {
      display: flex;
      flex-direction: column;
      gap: var(--mkb-card-gap, 8px);
      padding: 4px 8px 10px;
      overflow-y: auto;
      flex: 1;
      min-height: 60px;
    }
    .mkb-card {
      background: var(--mkb-card-bg, var(--color-panel, #fff));
      border: 1px solid var(--mkb-border, var(--color-border, #e3e0ea));
      border-radius: var(--mkb-radius-sm, var(--radius-sm, 6px));
      padding: var(--mkb-card-padding, 10px 12px);
      cursor: grab;
      transition: box-shadow var(--mkb-dur, 150ms) var(--mkb-ease, ease);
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
    .mkb-col-empty {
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
export class MosKanbanColumn {
  readonly board = input.required<KanbanBoard>();
  readonly column = input.required<KanbanGroup>();
  readonly items = input.required<KanbanItem[]>();
  readonly cardTemplate = input<TemplateRef<KanbanCardContext> | null>(null);
  readonly readOnly = input(false);

  readonly cardClick = output<KanbanItem>();
  readonly dropRejected = output<KanbanDropRejection>();

  protected readonly isFull = computed(() => {
    const { count, limit } = this.column();
    return limit !== undefined && count >= limit;
  });

  /** O CDK pergunta se o item pode ENTRAR — a resposta vem do core. */
  protected readonly enterPredicate = (drag: CdkDrag<string>): boolean =>
    canEnterColumn(this.board(), drag.data, this.column().id);

  protected onDrop(event: CdkDragDrop<string, string, string>): void {
    const itemId = event.item.data;
    const columnId = this.column().id;
    if (
      event.previousContainer === event.container &&
      event.previousIndex === event.currentIndex
    ) {
      return; // soltou onde estava
    }
    const result = executeDrop(this.board(), itemId, columnId, event.currentIndex);
    if (!result.ok) {
      this.dropRejected.emit({ itemId, columnId, reason: result.reason });
    }
  }

  protected contextFor(item: KanbanItem): KanbanCardContext {
    return { $implicit: item };
  }
}
