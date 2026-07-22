import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
} from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  TemplateRef,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

import { KanbanBoard, KanbanCardConfig, KanbanItem } from '@mosaicoo/kanban/core';

import { KanbanCardContext } from '../card/kanban-card-def';
import { MosKanbanCard } from '../card/mos-kanban-card';
import {
  KanbanBlockActionEvent,
  KanbanEntryActionEvent,
  KanbanEntryCheckEvent,
  KanbanEntryMoveRequest,
  MosKanbanCardBlocks,
} from '../card/mos-kanban-card-blocks';
import {
  CanDropEntryFn,
  canEnterCell,
  cellListId,
  DragCancelFlag,
  executeDrop,
  KanbanDragLifecycle,
} from '../drag/drag-controller';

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

/** Tecla de seta sobre um cartão focado — o board decide (navegar/mover). */
export interface KanbanCardKeyEvent {
  item: KanbanItem;
  key: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';
  /** Ctrl (ou Cmd): MOVE o cartão em vez de navegar o foco. */
  ctrl: boolean;
  /** Shift junto com Ctrl: move entre LANES. */
  shift: boolean;
}

/**
 * Uma CÉLULA do board (coluna × lane; sem lanes, a coluna inteira): drop list
 * do CDK + cartões. É a unidade de drop — toda decisão de movimento é
 * delegada ao core via drag-controller (preview == commit).
 */
@Component({
  selector: 'mos-kanban-cell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    NgTemplateOutlet,
    MosKanbanCard,
    MosKanbanCardBlocks,
  ],
  template: `
    <div
      class="mkb-cell-body"
      cdkDropList
      [id]="cellId()"
      [cdkDropListConnectedTo]="connectedTo()"
      [cdkDropListDisabled]="readOnly()"
      [cdkDropListEnterPredicate]="enterPredicate"
      (cdkDropListDropped)="onDrop($event)"
      role="listbox"
      aria-multiselectable="true"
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
          [cdkDragStartDelay]="dragStartDelay"
          role="option"
          tabindex="0"
          [class.is-selected]="selection().includes(item.id)"
          [attr.data-item]="item.id"
          [attr.aria-selected]="selection().includes(item.id)"
          aria-keyshortcuts="Control+ArrowLeft Control+ArrowRight Control+ArrowUp Control+ArrowDown"
          (click)="activate(item, $event)"
          (keydown)="onKeydown(item, $event)"
          (contextmenu)="onContextMenu(item, $event)"
          (cdkDragStarted)="lifecycle.emit({ phase: 'start', kind: 'card', id: item.id })"
          (cdkDragEnded)="lifecycle.emit({ phase: 'end', kind: 'card', id: item.id })"
        >
          @if (cardConfig()?.dragHandle && !readOnly()) {
            <span class="mkb-card-grip" cdkDragHandle aria-hidden="true">⠿</span>
          }
          @if (cardTemplate(); as tpl) {
            <ng-container *ngTemplateOutlet="tpl; context: { $implicit: item }" />
          } @else if (cardConfig(); as card) {
            <mos-kanban-card-blocks
              [blocks]="card.blocks"
              [item]="item"
              [registry]="board().registry"
              [locale]="board().locale"
              [column]="columnId()"
              [lane]="laneId()"
              [allCardIds]="allCardIds()"
              [canDropEntry]="canDropEntryFn"
              (action)="cardAction.emit($event)"
              (entryCheck)="entryCheck.emit($event)"
              (entryAction)="entryAction.emit($event)"
              (entryMove)="entryMove.emit($event)"
              (lifecycle)="lifecycle.emit($event)"
            />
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
    /* O host é FLEX (não block) e o corpo cresce por flex, não por
     * height:100%: a porcentagem não resolve contra a altura que o flex do
     * pai dá ao host, então o corpo crescia com os cartões e vazava para
     * fora do fundo da coluna em vez de rolar dentro dela. */
    :host {
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
    }
    .mkb-cell-body {
      display: flex;
      flex-direction: column;
      flex: 1;
      gap: var(--mkb-card-gap, 8px);
      padding: var(--mkb-cell-padding, 4px 8px 10px);
      overflow-y: auto;
      min-height: 60px;
    }
    .mkb-card {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: var(--mkb-block-gap, 8px);
      background: var(--mkb-card-bg, var(--color-panel, #fff));
      border: 1px solid var(--mkb-border, var(--color-border, #e3e0ea));
      border-radius: var(--mkb-radius-sm, var(--radius-sm, 6px));
      padding: var(--mkb-card-padding, 10px 12px);
      cursor: grab;
      -webkit-tap-highlight-color: transparent;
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
    /* alça do card (card.dragHandle): única área que inicia o arraste */
    .mkb-card-grip {
      position: absolute;
      top: 8px;
      right: 8px;
      cursor: grab;
      color: var(--mkb-muted, #6f6a7c);
      font-size: 11px;
      line-height: 1;
      user-select: none;
    }
    .mkb-card:has(.mkb-card-grip) {
      cursor: default;
    }
    /* clone que segue o ponteiro (vai para o body; o seletor de atributo da
     * encapsulação emulada continua casando no clone) */
    .mkb-card.cdk-drag-preview {
      box-shadow: 0 10px 28px rgb(0 0 0 / 0.22);
      rotate: 2deg;
      opacity: 0.95;
    }
    .mkb-card.cdk-drag-animating {
      transition: transform var(--mkb-dur-move, 180ms) var(--mkb-ease, ease);
    }
    @media (prefers-reduced-motion: reduce) {
      .mkb-card,
      .mkb-card.cdk-drag-animating {
        transition: none;
      }
      .mkb-card.cdk-drag-preview {
        rotate: none;
      }
    }
    /* Placeholder FIEL: o default do CDK é o PRÓPRIO elemento no fluxo, com
     * as dimensões reais — só o esmaecemos e marcamos o destino. */
    .mkb-card.cdk-drag-placeholder {
      opacity: 0.4;
      border: 1px dashed var(--mkb-accent, #5e35b1);
      background: color-mix(in srgb, var(--mkb-accent, #5e35b1) 6%, var(--mkb-card-bg, #fff));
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
  /** Modelo declarativo do cartão (do board.cardConfig); usado quando não há
   * template custom. */
  readonly cardConfig = input<KanbanCardConfig | null>(null);
  readonly readOnly = input(false);
  readonly selection = input<readonly string[]>([]);
  /** Ids das drop lists de células conectadas (fornecidos pelo board). */
  readonly connectedTo = input<string[]>([]);
  /** Ids de todos os cards (conexões do move-across de entries). */
  readonly allCardIds = input<string[]>([]);

  readonly cardActivate = output<KanbanCardActivation>();
  readonly cardContext = output<KanbanCardContextRequest>();
  readonly cardKey = output<KanbanCardKeyEvent>();
  readonly cardAction = output<KanbanBlockActionEvent>();
  readonly entryCheck = output<KanbanEntryCheckEvent>();
  readonly entryAction = output<KanbanEntryActionEvent>();
  readonly entryMove = output<KanbanEntryMoveRequest>();
  /** Ciclo de gesto (card/entry) — o board traduz em dragStarted/Ended. */
  readonly lifecycle = output<KanbanDragLifecycle>();
  readonly dropRejected = output<KanbanDropRejection>();

  /** Preview de drop de entry entre cards — MESMO caminho do commit. */
  protected readonly canDropEntryFn: CanDropEntryFn = (req) =>
    this.board().canMoveEntry({
      cardId: req.fromCardId,
      field: req.field,
      entryId: req.entryId,
      index: 0,
      toCardId: req.toCardId,
    }).ok;

  /** Toque segura 250ms antes de iniciar o drag — o scroll da lista continua
   * natural no touch; mouse arrasta imediatamente. */
  protected readonly dragStartDelay = { touch: 250, mouse: 0 };

  /** Id DOM da própria drop list (conectada às demais pelo board). */
  protected readonly cellId = computed(() =>
    cellListId(this.columnId(), this.laneId()),
  );

  protected label(): string {
    const lane = this.laneId();
    return lane ? `${this.columnId()} · ${lane}` : this.columnId();
  }

  /** O CDK pergunta se o item pode ENTRAR — a resposta vem do core. Drags de
   * grupo (coluna/lane, data = objeto) NÃO entram em célula: só cartões
   * (data = id string). */
  protected readonly enterPredicate = (drag: CdkDrag<unknown>): boolean =>
    typeof drag.data === 'string' &&
    canEnterCell(this.board(), drag.data, this.columnId(), this.laneId());

  /** Flag de cancelamento por Esc (provider do board; null fora dele). */
  private readonly cancelFlag = inject(DragCancelFlag, { optional: true });

  protected onDrop(event: CdkDragDrop<unknown, unknown, string>): void {
    if (this.cancelFlag?.consume()) return; // Esc: gesto cancelado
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

  protected onKeydown(item: KanbanItem, event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      this.cardActivate.emit({ item, toggle: event.ctrlKey || event.metaKey });
      return;
    }
    if (
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown' ||
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight'
    ) {
      event.preventDefault(); // senão a seta rola a lista
      this.cardKey.emit({
        item,
        key: event.key,
        ctrl: event.ctrlKey || event.metaKey,
        shift: event.shiftKey,
      });
    }
  }

  protected onContextMenu(item: KanbanItem, event: Event): void {
    const mouse = event as MouseEvent;
    event.preventDefault();
    this.cardContext.emit({ item, x: mouse.clientX, y: mouse.clientY });
  }
}
