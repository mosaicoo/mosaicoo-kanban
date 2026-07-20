import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
} from '@angular/cdk/drag-drop';
import { NgClass } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

import {
  entriesOf,
  KanbanBlock,
  KanbanCardAction,
  KanbanEntry,
  KanbanFact,
  KanbanItem,
  KanbanRegistry,
  KanbanValueStyle,
} from '@mosaicoo/kanban/core';

import {
  CanDropEntryFn,
  entriesListId,
  KanbanDragLifecycle,
} from '../drag/drag-controller';

import {
  CustomFormatter,
  formatDate,
  formatNumber,
  formatText,
  initials,
  resolveIcon,
} from './format';

export interface KanbanBlockActionEvent {
  item: KanbanItem;
  actionId: string;
}

/** Toggle do check de uma entry (bloco items, capability 'check'). */
export interface KanbanEntryCheckEvent {
  cardId: string;
  field: string;
  entryId: string;
  checkField: string;
  value: boolean;
}

/** Ação disparada numa entry (bloco items, capability 'action'). */
export interface KanbanEntryActionEvent {
  card: KanbanItem;
  entry: KanbanEntry;
  actionId: string;
}

/** Pedido de movimentação de entry (bloco items, capabilities 'reorder'/
 * 'move-across'). `cardId` é a ORIGEM; `toCardId` presente = entre cards. */
export interface KanbanEntryMoveRequest {
  cardId: string;
  field: string;
  entryId: string;
  index: number;
  toCardId?: string;
}

type CustomRenderer = (item: KanbanItem) => string;

/**
 * Renderiza a árvore de blocos DECLARATIVOS de um cartão (docs/01 §4; F5.5).
 * Recursivo (o bloco `row` reentra no próprio componente). Estilo é CSS
 * externo: cada bloco recebe classes-base estáveis (`mkb-block-*`,
 * `mkb-variant-*`, `mkb-tone-*`) + as classes do host (atributo `class`).
 */
@Component({
  selector: 'mos-kanban-card-blocks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgClass, CdkDropList, CdkDrag, CdkDragHandle, MosKanbanCardBlocks],
  template: `
    @for (block of blocks(); track $index) {
      @switch (block.type) {
        @case ('text') {
          @if (text(block); as v) {
            <div [ngClass]="classes(block)">
              @if (block.label) { <span class="mkb-label">{{ block.label }}</span> }
              <span class="mkb-text">{{ v }}</span>
            </div>
          }
        }
        @case ('number') {
          @if (num(block); as v) {
            <div [ngClass]="classes(block)">
              @if (block.label) { <span class="mkb-label">{{ block.label }}</span> }
              <span class="mkb-text">{{ v }}</span>
            </div>
          }
        }
        @case ('date') {
          @if (dateVal(block); as v) {
            <div [ngClass]="classes(block)">
              @if (block.label) { <span class="mkb-label">{{ block.label }}</span> }
              <span class="mkb-text">{{ v }}</span>
            </div>
          }
        }
        @case ('time') {
          @if (dateVal(block); as v) {
            <div [ngClass]="classes(block)">
              @if (block.label) { <span class="mkb-label">{{ block.label }}</span> }
              <span class="mkb-text">{{ v }}</span>
            </div>
          }
        }
        @case ('datetime') {
          @if (dateVal(block); as v) {
            <div [ngClass]="classes(block)">
              @if (block.label) { <span class="mkb-label">{{ block.label }}</span> }
              <span class="mkb-text">{{ v }}</span>
            </div>
          }
        }
        @case ('image') {
          @if (raw(block.field); as src) {
            <img
              [ngClass]="classes(block)"
              [class.mkb-image-rounded]="block.rounded"
              [src]="src"
              [alt]="block.alt ?? ''"
              loading="lazy"
            />
          }
        }
        @case ('tag') {
          @if (raw(block.field) !== undefined && raw(block.field) !== '') {
            <span [ngClass]="classes(block, valueStyle(block).tone ?? block.tone)">
              @if (valueStyle(block).icon; as ic) {
                <span class="mkb-icon" [innerHTML]="icon(ic)"></span>
              }
              {{ valueStyle(block).label ?? raw(block.field) }}
            </span>
          }
        }
        @case ('badge') {
          @if (raw(block.field) !== undefined && raw(block.field) !== '') {
            <span
              [ngClass]="classes(block, valueStyle(block).tone ?? block.tone)"
              [attr.title]="String(raw(block.field))"
            >
              <span class="mkb-icon" [innerHTML]="icon(valueStyle(block).icon ?? block.icon)"></span>
              @if (block.showText) {
                <span class="mkb-text">{{ valueStyle(block).label ?? raw(block.field) }}</span>
              }
            </span>
          }
        }
        @case ('icon') {
          <span [ngClass]="classes(block, block.tone)">
            <span class="mkb-icon" [innerHTML]="icon(block.icon)"></span>
          </span>
        }
        @case ('avatar') {
          @if (avatarName(block); as name) {
            <span [ngClass]="classes(block)">
              @if (raw(block.photoField); as photo) {
                <img class="mkb-avatar-img" [src]="photo" [alt]="name" loading="lazy" />
              } @else {
                <span class="mkb-avatar-initials">{{ ini(name) }}</span>
              }
              @if (block.nameField) { <span class="mkb-avatar-name">{{ name }}</span> }
            </span>
          }
        }
        @case ('facts') {
          <div [ngClass]="classes(block)">
            @for (fact of block.items; track $index) {
              @if (raw(fact.field) !== undefined && raw(fact.field) !== '') {
                <span class="mkb-fact">
                  @if (fact.icon) { <span class="mkb-icon" [innerHTML]="icon(fact.icon)"></span> }
                  <span class="mkb-fact-value">{{ factText(fact) }}</span>
                </span>
              }
            }
          </div>
        }
        @case ('items') {
          @if (entryList(block).length) {
            <div [ngClass]="classes(block)" [attr.data-entries]="block.field">
              @if (block.showProgress && block.checkField) {
                <div class="mkb-entries-progress">
                  <span class="mkb-entries-count">
                    {{ doneCount(block) }}/{{ entryList(block).length }}
                  </span>
                  <span class="mkb-progress-track">
                    <span
                      class="mkb-progress-fill"
                      [style.width.%]="(doneCount(block) / entryList(block).length) * 100"
                    ></span>
                  </span>
                </div>
              }
              <div
                class="mkb-entries-list"
                cdkDropList
                [id]="entriesId(block)"
                [cdkDropListData]="item().id"
                [cdkDropListConnectedTo]="entryConnections(block)"
                [cdkDropListDisabled]="!reorderEnabled(block)"
                [cdkDropListEnterPredicate]="entryPredicate(block)"
                (cdkDropListDropped)="onEntryDrop(block, $event)"
              >
                @for (entry of visibleEntries(block); track entry.id) {
                  <div
                    class="mkb-entry"
                    cdkDrag
                    [cdkDragData]="entry.id"
                    [cdkDragDisabled]="!reorderEnabled(block)"
                    [attr.data-entry]="entry.id"
                    [attr.tabindex]="reorderEnabled(block) ? 0 : null"
                    [attr.aria-keyshortcuts]="reorderEnabled(block) ? 'Control+ArrowUp Control+ArrowDown' : null"
                    (keydown)="onEntryKeydown(block, entry, $event)"
                    (cdkDragStarted)="lifecycle.emit({ phase: 'start', kind: 'entry', id: entry.id })"
                    (cdkDragEnded)="lifecycle.emit({ phase: 'end', kind: 'entry', id: entry.id })"
                  >
                    @if (reorderEnabled(block)) {
                      <span class="mkb-entry-grip" cdkDragHandle aria-hidden="true">⠿</span>
                    }
                    @if (hasCap(block, 'check') && block.checkField) {
                      <input
                        type="checkbox"
                        class="mkb-entry-check"
                        [checked]="isDone(block, entry)"
                        [attr.aria-label]="entryLabel(block, entry)"
                        (change)="toggleEntry(block, entry)"
                      />
                    }
                    <span class="mkb-entry-label" [class.is-done]="isDone(block, entry)">
                      {{ entryLabel(block, entry) }}
                    </span>
                    @if (hasCap(block, 'action')) {
                      @for (action of block.actions ?? []; track action.id) {
                        <button
                          type="button"
                          class="mkb-entry-action"
                          [attr.data-entry-action]="action.id"
                          (click)="emitEntryAction(block, entry, action.id, $event)"
                        >
                          {{ action.label }}
                        </button>
                      }
                    }
                  </div>
                }
              </div>
              @if (hiddenCount(block) > 0) {
                <span class="mkb-entries-more">+{{ hiddenCount(block) }}</span>
              }
            </div>
          }
        }
        @case ('alert') {
          @if (raw(block.field); as v) {
            <div [ngClass]="classes(block, block.tone ?? 'warning')" role="status">
              @if (block.icon) { <span class="mkb-icon" [innerHTML]="icon(block.icon)"></span> }
              <span class="mkb-text">{{ v }}</span>
            </div>
          }
        }
        @case ('progress') {
          <div [ngClass]="classes(block, block.tone)">
            @if (block.label) { <span class="mkb-label">{{ block.label }}</span> }
            <span
              class="mkb-progress-track"
              role="progressbar"
              [attr.aria-valuenow]="progressValue(block)"
              [attr.aria-valuemax]="block.max ?? 100"
            >
              <span class="mkb-progress-fill" [style.width.%]="progressPct(block)"></span>
            </span>
          </div>
        }
        @case ('divider') {
          <hr [ngClass]="classes(block)" />
        }
        @case ('actions') {
          <div [ngClass]="classes(block)">
            @for (action of visibleActions(block); track action.id) {
              <button
                type="button"
                class="mkb-action"
                [ngClass]="action.tone ? 'mkb-tone-' + action.tone : ''"
                (click)="emitAction(action, $event)"
              >
                @if (action.icon) { <span class="mkb-icon" [innerHTML]="icon(action.icon)"></span> }
                {{ action.label }}
              </button>
            }
          </div>
        }
        @case ('row') {
          <div [ngClass]="rowClasses(block)">
            <mos-kanban-card-blocks
              [blocks]="block.blocks"
              [item]="item()"
              [registry]="registry()"
              [locale]="locale()"
              [column]="column()"
              [lane]="lane()"
              [allCardIds]="allCardIds()"
              [canDropEntry]="canDropEntry()"
              (action)="action.emit($event)"
              (entryCheck)="entryCheck.emit($event)"
              (entryAction)="entryAction.emit($event)"
              (entryMove)="entryMove.emit($event)"
              (lifecycle)="lifecycle.emit($event)"
            />
          </div>
        }
        @case ('custom') {
          <div [ngClass]="classes(block)" [innerHTML]="customHtml(block.renderer)"></div>
        }
      }
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    .mkb-block {
      min-width: 0;
    }
    .mkb-label {
      display: block;
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.3px;
      text-transform: uppercase;
      color: var(--mkb-muted, #6f6a7c);
    }
    .mkb-block-text .mkb-text,
    .mkb-block-number .mkb-text {
      color: var(--mkb-foreground, #241f33);
      overflow-wrap: anywhere;
    }
    .mkb-variant-title .mkb-text {
      font-size: 14px;
      font-weight: 600;
    }
    .mkb-variant-subtitle .mkb-text {
      font-size: 12px;
      color: var(--mkb-muted, #6f6a7c);
    }
    .mkb-variant-caption .mkb-text {
      font-size: 10.5px;
      color: var(--mkb-muted, #6f6a7c);
    }
    .mkb-variant-highlight .mkb-text {
      font-size: 15px;
      font-weight: 700;
      color: var(--mkb-accent, #5e35b1);
    }
    .mkb-block-image {
      display: block;
      width: 100%;
      height: auto;
      object-fit: cover;
      border-radius: var(--mkb-radius-sm, 6px);
    }
    .mkb-image-rounded {
      border-radius: 999px;
    }
    .mkb-block-tag {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 10.5px;
      font-weight: 600;
      padding: 1px 8px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--mkb-tone, var(--mkb-accent, #5e35b1)) 14%, transparent);
      color: var(--mkb-tone, var(--mkb-accent, #5e35b1));
    }
    .mkb-block-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: var(--mkb-tone, var(--mkb-muted, #6f6a7c));
    }
    .mkb-block-icon {
      display: inline-flex;
      color: var(--mkb-tone, var(--mkb-muted, #6f6a7c));
    }
    .mkb-block-avatar {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .mkb-avatar-img,
    .mkb-avatar-initials {
      width: 24px;
      height: 24px;
      border-radius: 999px;
      flex: none;
    }
    .mkb-avatar-initials {
      display: grid;
      place-items: center;
      font-size: 10px;
      font-weight: 700;
      color: #fff;
      background: var(--mkb-accent, #5e35b1);
    }
    .mkb-avatar-name {
      font-size: 12px;
      color: var(--mkb-foreground, #241f33);
    }
    .mkb-block-facts {
      display: flex;
      flex-wrap: wrap;
      gap: var(--mkb-fact-gap, 10px);
      font-size: 11.5px;
      color: var(--mkb-muted, #6f6a7c);
    }
    .mkb-fact {
      display: inline-flex;
      align-items: center;
      gap: 3px;
    }
    .mkb-block-items {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .mkb-entries-progress {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .mkb-entries-count {
      font-size: 10.5px;
      font-weight: 600;
      color: var(--mkb-muted, #6f6a7c);
    }
    .mkb-entries-progress .mkb-progress-track {
      flex: 1;
    }
    .mkb-entries-list {
      display: flex;
      flex-direction: column;
      gap: var(--mkb-entry-gap, 4px);
    }
    .mkb-entry {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 4px 8px;
      font-size: 12px;
      color: var(--mkb-foreground, #241f33);
      background: var(--mkb-column-bg, #efedf3);
      border: 1px solid var(--mkb-border, #e3e0ea);
      border-radius: var(--mkb-radius-sm, 6px);
    }
    .mkb-entry.cdk-drag-placeholder {
      opacity: 0.4;
      border-style: dashed;
    }
    .mkb-entry.cdk-drag-preview {
      box-shadow: 0 6px 18px rgb(0 0 0 / 0.2);
    }
    .mkb-entry-grip {
      cursor: grab;
      color: var(--mkb-muted, #6f6a7c);
      font-size: 10px;
      line-height: 1;
      user-select: none;
    }
    .mkb-entry-check {
      accent-color: var(--mkb-accent, #5e35b1);
      margin: 0;
      flex: none;
    }
    .mkb-entry-label {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .mkb-entry-label.is-done {
      text-decoration: line-through;
      color: var(--mkb-muted, #6f6a7c);
    }
    .mkb-entry-action {
      padding: 2px 8px;
      border: 1px solid var(--mkb-border-strong, #c9c4d4);
      border-radius: var(--mkb-radius-sm, 6px);
      background: var(--mkb-card-bg, #fff);
      color: var(--mkb-foreground, #241f33);
      font: inherit;
      font-size: 10.5px;
      cursor: pointer;
    }
    .mkb-entries-more {
      font-size: 10.5px;
      color: var(--mkb-muted, #6f6a7c);
    }
    .mkb-block-alert {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 10px;
      border-radius: var(--mkb-radius-sm, 6px);
      font-size: 11.5px;
      background: color-mix(in srgb, var(--mkb-tone, var(--mkb-warning, #9a6b00)) 14%, transparent);
      color: var(--mkb-tone, var(--mkb-warning, #9a6b00));
    }
    .mkb-block-progress {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .mkb-progress-track {
      display: block;
      height: 6px;
      border-radius: 999px;
      background: var(--mkb-border, #e3e0ea);
      overflow: hidden;
    }
    .mkb-progress-fill {
      display: block;
      height: 100%;
      border-radius: 999px;
      background: var(--mkb-tone, var(--mkb-accent, #5e35b1));
    }
    .mkb-block-divider {
      border: 0;
      border-top: 1px solid var(--mkb-border, #e3e0ea);
      margin: 2px 0;
    }
    .mkb-block-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .mkb-action {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 5px 10px;
      border: 1px solid var(--mkb-border-strong, #c9c4d4);
      border-radius: var(--mkb-radius-sm, 6px);
      background: var(--mkb-card-bg, #fff);
      color: var(--mkb-tone, var(--mkb-foreground, #241f33));
      font: inherit;
      font-size: 12px;
      cursor: pointer;
    }
    .mkb-action:hover {
      border-color: var(--mkb-tone, var(--mkb-accent, #5e35b1));
    }
    .mkb-block-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .mkb-row-between {
      justify-content: space-between;
    }
    .mkb-row-center {
      justify-content: center;
    }
    .mkb-row-end {
      justify-content: flex-end;
    }
    .mkb-row-wrap {
      flex-wrap: wrap;
    }
    .mkb-icon {
      display: inline-flex;
      align-items: center;
    }
    /* tons — significado (a11y), redefiníveis pelo host via --mkb-tone-* */
    .mkb-tone-info { --mkb-tone: var(--mkb-info, #2264c4); }
    .mkb-tone-success { --mkb-tone: var(--mkb-success, #1b6e3c); }
    .mkb-tone-warning { --mkb-tone: var(--mkb-warning, #9a6b00); }
    .mkb-tone-danger { --mkb-tone: var(--mkb-danger, #b3261e); }
    .mkb-tone-neutral { --mkb-tone: var(--mkb-muted, #6f6a7c); }
  `,
})
export class MosKanbanCardBlocks {
  readonly blocks = input.required<KanbanBlock[]>();
  readonly item = input.required<KanbanItem>();
  readonly registry = input<KanbanRegistry | undefined>(undefined);
  readonly locale = input<string | undefined>(undefined);
  readonly column = input<string | undefined>(undefined);
  readonly lane = input<string | undefined>(undefined);
  /** Ids de TODOS os cards do board — conexões do 'move-across'. */
  readonly allCardIds = input<string[]>([]);
  /** Preview de drop de entry entre cards (vem do board.canMoveEntry). */
  readonly canDropEntry = input<CanDropEntryFn | null>(null);

  readonly action = output<KanbanBlockActionEvent>();
  readonly entryCheck = output<KanbanEntryCheckEvent>();
  readonly entryAction = output<KanbanEntryActionEvent>();
  readonly entryMove = output<KanbanEntryMoveRequest>();
  /** Ciclo do gesto de arraste de entry (docs/02 §9). */
  readonly lifecycle = output<KanbanDragLifecycle>();

  private readonly sanitizer = inject(DomSanitizer);
  private readonly ctx = computed(() => ({
    locale: this.locale(),
    registry: this.registry(),
  }));

  protected readonly String = String;

  protected raw(field: string | undefined): unknown {
    return field === undefined ? undefined : this.item()[field];
  }

  protected text(block: Extract<KanbanBlock, { type: 'text' }>): string {
    return formatText(this.raw(block.field), block, this.item(), this.ctx());
  }

  protected num(block: Extract<KanbanBlock, { type: 'number' }>): string {
    return formatNumber(this.raw(block.field), block, this.ctx());
  }

  protected dateVal(
    block: Extract<KanbanBlock, { type: 'date' | 'time' | 'datetime' }>,
  ): string {
    const value = this.raw(block.field);
    if (block.type === 'time') {
      return formatDate(value, { withDate: false, withTime: true, timeStyle: block.timeStyle }, this.ctx());
    }
    if (block.type === 'datetime') {
      return formatDate(
        value,
        { withTime: true, dateStyle: block.dateStyle, timeStyle: block.timeStyle, relative: block.relative },
        this.ctx(),
      );
    }
    return formatDate(value, { dateStyle: block.dateStyle, relative: block.relative }, this.ctx());
  }

  protected valueStyle(
    block: Extract<KanbanBlock, { type: 'tag' | 'badge' }>,
  ): KanbanValueStyle {
    const value = this.raw(block.field);
    return block.map?.[String(value)] ?? {};
  }

  protected factText(fact: KanbanFact): string {
    return `${fact.prefix ?? ''}${String(this.raw(fact.field))}${fact.suffix ?? ''}`;
  }

  protected avatarName(block: Extract<KanbanBlock, { type: 'avatar' }>): string {
    const name = this.raw(block.nameField);
    if (typeof name === 'string' && name !== '') return name;
    return this.raw(block.photoField) ? ' ' : '';
  }

  protected ini(name: string): string {
    return initials(name);
  }

  protected progressValue(block: Extract<KanbanBlock, { type: 'progress' }>): number {
    const v = Number(this.raw(block.field));
    return isNaN(v) ? 0 : v;
  }

  protected progressPct(block: Extract<KanbanBlock, { type: 'progress' }>): number {
    const max = block.max ?? 100;
    return max <= 0 ? 0 : Math.max(0, Math.min(100, (this.progressValue(block) / max) * 100));
  }

  protected visibleActions(
    block: Extract<KanbanBlock, { type: 'actions' }>,
  ): KanbanCardAction[] {
    return block.items.filter((a) => this.matchesWhen(a));
  }

  // ---- bloco 'items' (entries do card) --------------------------------------

  protected entryList(block: Extract<KanbanBlock, { type: 'items' }>): KanbanEntry[] {
    return entriesOf(this.item(), block.field);
  }

  protected visibleEntries(block: Extract<KanbanBlock, { type: 'items' }>): KanbanEntry[] {
    const list = this.entryList(block);
    return block.maxVisible !== undefined ? list.slice(0, block.maxVisible) : list;
  }

  protected hiddenCount(block: Extract<KanbanBlock, { type: 'items' }>): number {
    return this.entryList(block).length - this.visibleEntries(block).length;
  }

  protected hasCap(
    block: Extract<KanbanBlock, { type: 'items' }>,
    cap: 'check' | 'reorder' | 'move-across' | 'action',
  ): boolean {
    return block.capabilities?.includes(cap) ?? false;
  }

  /** 'move-across' implica 'reorder'. */
  protected reorderEnabled(block: Extract<KanbanBlock, { type: 'items' }>): boolean {
    return this.hasCap(block, 'reorder') || this.hasCap(block, 'move-across');
  }

  protected entriesId(block: Extract<KanbanBlock, { type: 'items' }>): string {
    return entriesListId(this.item().id, block.field);
  }

  /** Conexões do move-across: listas do MESMO field nos outros cards. */
  protected entryConnections(block: Extract<KanbanBlock, { type: 'items' }>): string[] {
    if (!this.hasCap(block, 'move-across')) return [];
    const self = this.item().id;
    return this.allCardIds()
      .filter((id) => id !== self)
      .map((id) => entriesListId(id, block.field));
  }

  /** enterPredicate por bloco (identidade cacheada p/ o CDK). */
  private readonly predicateCache = new WeakMap<object, (drag: CdkDrag<string>) => boolean>();
  protected entryPredicate(
    block: Extract<KanbanBlock, { type: 'items' }>,
  ): (drag: CdkDrag<string>) => boolean {
    let fn = this.predicateCache.get(block);
    if (!fn) {
      fn = (drag: CdkDrag<string>) => {
        const fromCardId = drag.dropContainer.data as string;
        const toCardId = this.item().id;
        if (fromCardId === toCardId) return true; // reorder local
        const can = this.canDropEntry();
        return can
          ? can({ fromCardId, toCardId, field: block.field, entryId: drag.data })
          : true;
      };
      this.predicateCache.set(block, fn);
    }
    return fn;
  }

  /** Ctrl+↑/↓ move a entry focada (índice entre as remanescentes). */
  protected onEntryKeydown(
    block: Extract<KanbanBlock, { type: 'items' }>,
    entry: KanbanEntry,
    event: KeyboardEvent,
  ): void {
    if (!this.reorderEnabled(block) || !(event.ctrlKey || event.metaKey)) return;
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    event.stopPropagation(); // não aciona o teclado do CARD
    const list = this.entryList(block);
    const idx = list.findIndex((e) => e.id === entry.id);
    const target = idx + (event.key === 'ArrowDown' ? 1 : -1);
    if (target < 0 || target >= list.length) return;
    this.entryMove.emit({
      cardId: this.item().id,
      field: block.field,
      entryId: entry.id,
      index: target,
    });
    // refoco após o re-render
    const host = (event.target as HTMLElement).closest('.mkb-block-items');
    setTimeout(() => {
      const rows = host?.querySelectorAll<HTMLElement>('[data-entry]') ?? [];
      for (const row of Array.from(rows)) {
        if (row.dataset['entry'] === entry.id) {
          row.focus();
          return;
        }
      }
    });
  }

  protected isDone(
    block: Extract<KanbanBlock, { type: 'items' }>,
    entry: KanbanEntry,
  ): boolean {
    return block.checkField !== undefined && entry[block.checkField] === true;
  }

  protected entryLabel(
    block: Extract<KanbanBlock, { type: 'items' }>,
    entry: KanbanEntry,
  ): string {
    const label = entry[block.labelField ?? 'label'];
    return typeof label === 'string' && label !== '' ? label : entry.id;
  }

  protected doneCount(block: Extract<KanbanBlock, { type: 'items' }>): number {
    return this.entryList(block).filter((e) => this.isDone(block, e)).length;
  }

  protected toggleEntry(
    block: Extract<KanbanBlock, { type: 'items' }>,
    entry: KanbanEntry,
  ): void {
    if (!block.checkField) return;
    this.entryCheck.emit({
      cardId: this.item().id,
      field: block.field,
      entryId: entry.id,
      checkField: block.checkField,
      value: !this.isDone(block, entry),
    });
  }

  protected emitEntryAction(
    _block: Extract<KanbanBlock, { type: 'items' }>,
    entry: KanbanEntry,
    actionId: string,
    event: Event,
  ): void {
    event.stopPropagation(); // não seleciona o card
    this.entryAction.emit({ card: this.item(), entry, actionId });
  }

  /** CDK: currentIndex == posição entre as REMANESCENTES (mesma semântica do
   * índice do comando moveEntry); cross-container → move entre cards. */
  protected onEntryDrop(
    block: Extract<KanbanBlock, { type: 'items' }>,
    event: CdkDragDrop<string, string, string>,
  ): void {
    const fromCardId = event.previousContainer.data;
    const toCardId = this.item().id;
    const cross = fromCardId !== toCardId;
    if (!cross && event.previousIndex === event.currentIndex) return;
    this.entryMove.emit({
      cardId: fromCardId,
      field: block.field,
      entryId: event.item.data,
      index: event.currentIndex,
      toCardId: cross ? toCardId : undefined,
    });
  }

  private matchesWhen(action: KanbanCardAction): boolean {
    const when = action.when;
    if (!when) return true;
    const has = (side: string | string[] | undefined, value: string | undefined) =>
      side === undefined ||
      (Array.isArray(side) ? side.includes(value as string) : side === value);
    return has(when.column, this.column()) && has(when.lane, this.lane());
  }

  protected emitAction(action: KanbanCardAction, event: Event): void {
    event.stopPropagation(); // não seleciona o cartão ao clicar na ação
    this.action.emit({ item: this.item(), actionId: action.id });
  }

  protected icon(name: string | undefined): SafeHtml | string {
    const resolved = resolveIcon(name, this.registry());
    return resolved.markup
      ? this.sanitizer.bypassSecurityTrustHtml(resolved.markup)
      : (resolved.text ?? '');
  }

  protected customHtml(renderer: string): SafeHtml | string {
    const fn = this.registry()?.get<CustomRenderer>(`renderer:${renderer}`);
    return fn ? this.sanitizer.bypassSecurityTrustHtml(fn(this.item())) : '';
  }

  protected classes(block: KanbanBlock, tone?: string): string[] {
    const out = ['mkb-block', `mkb-block-${block.type}`];
    if ('variant' in block && block.variant) out.push(`mkb-variant-${block.variant}`);
    if (tone) out.push(`mkb-tone-${tone}`);
    if (block.class) {
      Array.isArray(block.class) ? out.push(...block.class) : out.push(block.class);
    }
    return out;
  }

  protected rowClasses(block: Extract<KanbanBlock, { type: 'row' }>): string[] {
    const out = this.classes(block);
    if (block.align && block.align !== 'start') out.push(`mkb-row-${block.align}`);
    if (block.wrap) out.push('mkb-row-wrap');
    return out;
  }
}
