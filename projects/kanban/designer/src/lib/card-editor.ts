import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  KanbanBlock,
  KanbanBlockType,
  KanbanCardAction,
  KanbanFact,
} from '@mosaicoo/kanban/core';

import { MkbCombo, MkbComboOption } from './combo';
import { BLOCK_FIELDS, BLOCK_TYPE_LABELS, BlockFieldDef } from './design-meta';
import { DesignerStore } from './designer-store';
import { MkbIcon } from './icon';

const TYPE_LABEL = new Map(BLOCK_TYPE_LABELS.map((t) => [t.type, t.label]));

/** Bloco novo mínimo VÁLIDO por tipo (campos obrigatórios preenchidos). */
function blankBlock(type: KanbanBlockType): KanbanBlock {
  switch (type) {
    case 'icon':
      return { type, icon: 'star' };
    case 'avatar':
      return { type, nameField: 'owner' };
    case 'facts':
      return { type, items: [{ field: 'campo' }] };
    case 'actions':
      return { type, items: [{ id: 'acao-1', label: 'Ação' }] };
    case 'divider':
      return { type };
    case 'row':
      return { type, blocks: [] };
    case 'custom':
      return { type, renderer: 'renderer:custom' };
    default:
      return { type, field: 'campo' } as KanbanBlock;
  }
}

/**
 * Editor do CARTÃO: árvore de blocos (com `row` de um nível) + painel de
 * propriedades GERADO a partir de BLOCK_FIELDS — novos campos entram na
 * tabela, não em template escrito à mão.
 */
@Component({
  selector: 'mkb-card-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, FormsModule, CdkDropList, CdkDrag, CdkDragHandle, MkbCombo, MkbIcon],
  styleUrl: './designer.css',
  template: `
    <div class="mkbd-options">
      <label class="mkbd-switch mkbd-switch-boxed">
        <input
          type="checkbox"
          [ngModel]="config().card?.dragHandle ?? false"
          (ngModelChange)="setDragHandle($event)"
        />
        Arrastar só pela alça
      </label>
    </div>

    <div class="mkbd-section">
      <span class="mkbd-overline">Blocos do cartão</span>
      <span class="mkbd-count">{{ blocks().length }}</span>
    </div>

    <!-- Listas AUTÔNOMAS (sem cdkDropListGroup): a raiz e os filhos de cada
         linha reordenam dentro de si. Conectar ancestral com descendente foi
         o que quebrou o DnD do board no spike D0. -->
    <div
      class="mkbd-rows"
      role="tree"
      aria-label="Blocos do cartão"
      cdkDropList
      (cdkDropListDropped)="dropBlock([], $event)"
    >
      @for (block of blocks(); track $index; let i = $index) {
        <!-- cdkDrag e a alça ficam AQUI, no mesmo template do cdkDropList:
             as queries do CDK seguem a posição de DECLARAÇÃO, então um
             ng-template com outlet não é registrado pela lista. Só o CORPO
             da linha continua fatorado no template. -->
        <div
          class="mkbd-row mkbd-block"
          role="treeitem"
          tabindex="0"
          cdkDrag
          cdkDragLockAxis="y"
          [class.mkbd-row-selected]="isSelected([i])"
          [attr.aria-selected]="isSelected([i])"
          (click)="select([i])"
          (keydown.enter)="select([i])"
        >
          <span class="mkbd-handle" cdkDragHandle [attr.aria-label]="'Arrastar bloco ' + typeLabel(block.type)">
            <mkb-icon name="drag" />
          </span>
          <ng-container
            *ngTemplateOutlet="blockBody; context: { block, path: [i], siblings: blocks().length }"
          />
        </div>

        @if (block.type === 'row') {
          <div
            class="mkbd-rows mkbd-nested"
            cdkDropList
            (cdkDropListDropped)="dropBlock([i], $event)"
          >
            @for (child of rowChildren(block); track $index; let j = $index) {
              <div
                class="mkbd-row mkbd-block mkbd-block-child"
                role="treeitem"
                tabindex="0"
                cdkDrag
                cdkDragLockAxis="y"
                [class.mkbd-row-selected]="isSelected([i, j])"
                [attr.aria-selected]="isSelected([i, j])"
                (click)="select([i, j])"
                (keydown.enter)="select([i, j])"
              >
                <span class="mkbd-handle" cdkDragHandle [attr.aria-label]="'Arrastar bloco ' + typeLabel(child.type)">
                  <mkb-icon name="drag" />
                </span>
                <ng-container
                  *ngTemplateOutlet="
                    blockBody;
                    context: { block: child, path: [i, j], siblings: rowChildren(block).length }
                  "
                />
              </div>
            }
          </div>
        }
      } @empty {
        <p class="mkbd-hint">Nenhum bloco — o cartão renderiza vazio. Adicione abaixo.</p>
      }
    </div>

    <!-- Corpo da linha (sem a alça): compartilhado pela raiz e pelos filhos. -->
    <ng-template #blockBody let-block="block" let-path="path" let-siblings="siblings">
      <span class="mkbd-block-type">{{ typeLabel(block.type) }}</span>
      <span class="mkbd-block-summary">{{ summary(block) }}</span>
      <div class="mkbd-row-ctrls">
        <button
          class="mkbd-icon-btn"
          type="button"
          (click)="move(path, -1); $event.stopPropagation()"
          [disabled]="path[path.length - 1] === 0"
          aria-label="Mover para cima"
        >
          <mkb-icon name="up" />
        </button>
        <button
          class="mkbd-icon-btn"
          type="button"
          (click)="move(path, 1); $event.stopPropagation()"
          [disabled]="path[path.length - 1] === siblings - 1"
          aria-label="Mover para baixo"
        >
          <mkb-icon name="down" />
        </button>
        <button
          class="mkbd-icon-btn mkbd-icon-btn-danger"
          type="button"
          (click)="remove(path); $event.stopPropagation()"
          aria-label="Remover bloco"
        >
          <mkb-icon name="close" />
        </button>
      </div>
    </ng-template>

    <div class="mkbd-new-block">
      <mkb-combo
        label="Tipo do novo bloco"
        [options]="blockTypeOptions"
        [value]="newType()"
        (valueChange)="newType.set($any($event))"
      />
      <button class="mkbd-btn mkbd-btn-outline" type="button" (click)="add(false)">
        <mkb-icon name="add" />
        Adicionar
      </button>
      @if (selectedIsRow()) {
        <button class="mkbd-btn mkbd-btn-tonal" type="button" (click)="add(true)">
          <mkb-icon name="add" />
          Dentro da linha
        </button>
      }
    </div>

    @if (selectedBlock(); as block) {
      <div class="mkbd-section">
        <span class="mkbd-overline">Propriedades · {{ typeLabel(block.type) }}</span>
      </div>
      <div class="mkbd-stack">
        @for (def of fieldsFor(block.type); track def.key) {
          @switch (def.kind) {
            @case ('text') {
              <label class="mkbd-field">
                <span class="mkbd-label">{{ def.label }}</span>
                <input
                  [ngModel]="str(block, def.key)"
                  (ngModelChange)="setProp(def.key, $event || undefined)"
                  [placeholder]="def.hint ?? ''"
                />
              </label>
            }
            @case ('number') {
              <label class="mkbd-field mkbd-field-sm">
                <span class="mkbd-label">{{ def.label }}</span>
                <input
                  type="number"
                  [ngModel]="num(block, def.key)"
                  (ngModelChange)="setProp(def.key, $event === null || $event === '' ? undefined : +$event)"
                />
              </label>
            }
            @case ('toggle') {
              <label class="mkbd-switch mkbd-switch-boxed">
                <input
                  type="checkbox"
                  [ngModel]="bool(block, def.key)"
                  (ngModelChange)="setProp(def.key, $event || undefined)"
                />
                {{ def.label }}
              </label>
            }
            @case ('select') {
              <mkb-combo
                [label]="def.label"
                [options]="selectOptions(def)"
                [value]="str(block, def.key)"
                (valueChange)="setProp(def.key, $event || undefined)"
              />
            }
            @case ('csv') {
              <label class="mkbd-field mkbd-field-grow">
                <span class="mkbd-label">{{ def.label }}</span>
                <input [ngModel]="csv(block, def.key)" (ngModelChange)="setCsv(def.key, $event)" />
              </label>
            }
            @case ('json') {
              <label class="mkbd-field mkbd-field-area mkbd-field-full">
                <span class="mkbd-label">{{ def.label }}</span>
                <textarea rows="4" [value]="json(block, def.key)" (change)="setJson(def.key, $event)"></textarea>
              </label>
              <p class="mkbd-hint mkbd-full" [class.mkbd-error-text]="jsonError()">
                {{ jsonError() || def.hint || 'Objeto JSON; vazio remove.' }}
              </p>
            }
            @case ('capabilities') {
              <div class="mkbd-caps">
                <span class="mkbd-caps-label">{{ def.label }}</span>
                @for (cap of allCapabilities; track cap) {
                  <label class="mkbd-check">
                    <input
                      type="checkbox"
                      [ngModel]="hasCapability(block, cap)"
                      (ngModelChange)="toggleCapability(cap, $event)"
                    />
                    {{ cap }}
                  </label>
                }
              </div>
            }
            @case ('facts') {
              <div class="mkbd-sub">
                <span class="mkbd-caps-label">{{ def.label }}</span>
                @for (fact of facts(block); track $index; let fi = $index) {
                  <div class="mkbd-stack mkbd-subrow">
                    <label class="mkbd-field mkbd-field-sm">
                      <span class="mkbd-label">Campo</span>
                      <input [ngModel]="fact.field" (ngModelChange)="setFact(fi, 'field', $event)" />
                    </label>
                    <label class="mkbd-field mkbd-field-sm">
                      <span class="mkbd-label">Ícone</span>
                      <input [ngModel]="fact.icon ?? ''" (ngModelChange)="setFact(fi, 'icon', $event || undefined)" />
                    </label>
                    <label class="mkbd-field mkbd-field-sm">
                      <span class="mkbd-label">Rótulo</span>
                      <input [ngModel]="fact.label ?? ''" (ngModelChange)="setFact(fi, 'label', $event || undefined)" />
                    </label>
                    <label class="mkbd-field mkbd-field-sm">
                      <span class="mkbd-label">Prefixo</span>
                      <input [ngModel]="fact.prefix ?? ''" (ngModelChange)="setFact(fi, 'prefix', $event || undefined)" />
                    </label>
                    <label class="mkbd-field mkbd-field-sm">
                      <span class="mkbd-label">Sufixo</span>
                      <input [ngModel]="fact.suffix ?? ''" (ngModelChange)="setFact(fi, 'suffix', $event || undefined)" />
                    </label>
                    <button
                      class="mkbd-icon-btn mkbd-icon-btn-danger"
                      type="button"
                      (click)="removeListItem(def.key, fi)"
                      aria-label="Remover fato"
                    >
                      <mkb-icon name="close" />
                    </button>
                  </div>
                }
                <button class="mkbd-add mkbd-add-sm" type="button" (click)="addFact(def.key)">
                  <mkb-icon name="add" />
                  Fato
                </button>
              </div>
            }
            @case ('card-actions') {
              <div class="mkbd-sub">
                <span class="mkbd-caps-label">{{ def.label }}</span>
                @for (action of actions(block, def.key); track $index; let ai = $index) {
                  <div class="mkbd-stack mkbd-subrow">
                    <label class="mkbd-field mkbd-field-sm mkbd-field-mono">
                      <span class="mkbd-label">Id</span>
                      <input [ngModel]="action.id" (ngModelChange)="setAction(def.key, ai, 'id', $event)" />
                    </label>
                    <label class="mkbd-field mkbd-field-sm">
                      <span class="mkbd-label">Rótulo</span>
                      <input [ngModel]="action.label" (ngModelChange)="setAction(def.key, ai, 'label', $event)" />
                    </label>
                    <label class="mkbd-field mkbd-field-sm">
                      <span class="mkbd-label">Ícone</span>
                      <input [ngModel]="action.icon ?? ''" (ngModelChange)="setAction(def.key, ai, 'icon', $event || undefined)" />
                    </label>
                    <mkb-combo
                      class="mkbd-field-sm"
                      label="Tom"
                      [options]="toneOptions"
                      [value]="action.tone ?? ''"
                      (valueChange)="setAction(def.key, ai, 'tone', $event || undefined)"
                    />
                    <label class="mkbd-field mkbd-field-sm">
                      <span class="mkbd-label">Só nas colunas</span>
                      <input
                        placeholder="col-a, col-b"
                        [ngModel]="whenColumns(action)"
                        (ngModelChange)="setActionWhen(def.key, ai, $event)"
                      />
                    </label>
                    <button
                      class="mkbd-icon-btn mkbd-icon-btn-danger"
                      type="button"
                      (click)="removeListItem(def.key, ai)"
                      aria-label="Remover ação"
                    >
                      <mkb-icon name="close" />
                    </button>
                  </div>
                }
                <button class="mkbd-add mkbd-add-sm" type="button" (click)="addAction(def.key)">
                  <mkb-icon name="add" />
                  Ação
                </button>
              </div>
            }
          }
        }
      </div>
    } @else {
      <p class="mkbd-hint">Selecione um bloco para editar as propriedades.</p>
    }
  `,
  styles: `
    :host { display: block; }
    .mkbd-block {
      grid-template-columns: 22px auto minmax(0, 1fr) auto;
      cursor: pointer;
      border-left-color: var(--mkbd-border-strong);
    }
    .mkbd-block:focus-visible { outline: none; box-shadow: var(--mkbd-focus-ring); }
    .mkbd-block-child { border-left-color: var(--mkbd-primary-outline); }
    /* filhos de uma linha (bloco row) ficam recuados como lista própria */
    .mkbd-nested { margin-left: 26px; margin-top: 3px; gap: 3px; }
    .mkbd-handle[cdkDragHandle] { cursor: grab; touch-action: none; }
    .mkbd-block.cdk-drag-preview {
      box-shadow: var(--elevation-3, 0 8px 30px rgba(20, 22, 30, 0.14));
      opacity: 0.96;
    }
    .mkbd-block.cdk-drag-placeholder { opacity: 0.35; }
    .cdk-drop-list-dragging .mkbd-block:not(.cdk-drag-placeholder) {
      transition: transform var(--mkbd-dur) var(--mkbd-ease);
    }
    .mkbd-block-type { font-size: 12.5px; font-weight: 500; }
    .mkbd-block-summary {
      font: 500 11.5px var(--mkbd-font-mono);
      color: var(--mkbd-muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .mkbd-new-block { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 12px; }
    .mkbd-new-block .mkbd-field { width: 230px; }
    .mkbd-new-block .mkbd-field > .mkbd-label { background: var(--mkbd-canvas); }
    .mkbd-caps, .mkbd-sub { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; width: 100%; }
    .mkbd-sub { flex-direction: column; align-items: stretch; gap: 8px; }
    .mkbd-subrow { flex-wrap: wrap; }
    .mkbd-caps-label { font: 500 11px var(--mkbd-font-mono); letter-spacing: .5px; text-transform: uppercase; color: var(--mkbd-muted); }
    .mkbd-full { flex: 1 0 100%; margin: 0; }
    .mkbd-error-text { color: var(--mkbd-error); }
  `,
})
export class MkbCardEditor {
  protected readonly store = inject(DesignerStore);
  protected readonly config = this.store.config;

  protected readonly blockTypeOptions: MkbComboOption[] = BLOCK_TYPE_LABELS.map((t) => ({
    value: t.type,
    label: t.label,
  }));
  protected readonly toneOptions: MkbComboOption[] = ['', 'neutral', 'info', 'success', 'warning', 'danger'].map(
    (tone) => ({ value: tone, label: tone || '—' }),
  );
  protected readonly allCapabilities = ['check', 'reorder', 'move-across', 'action'] as const;

  /** Opções por descritor de campo — memoizadas: os defs são constantes do
   * módulo, então a referência da lista precisa ser estável entre ciclos. */
  private readonly selectOptionsCache = new WeakMap<BlockFieldDef, MkbComboOption[]>();
  protected selectOptions(def: BlockFieldDef): MkbComboOption[] {
    let options = this.selectOptionsCache.get(def);
    if (!options) {
      options = (def.options ?? []).map((opt) => ({ value: opt, label: opt || '—' }));
      this.selectOptionsCache.set(def, options);
    }
    return options;
  }

  protected readonly newType = signal<KanbanBlockType>('text');
  protected readonly selectedPath = signal<number[] | null>(null);
  protected readonly jsonError = signal<string | null>(null);

  protected readonly selectedBlock = computed<KanbanBlock | null>(() => {
    const path = this.selectedPath();
    return path ? this.blockAt(this.config().card?.blocks ?? [], path) : null;
  });

  protected blocks(): KanbanBlock[] {
    return this.config().card?.blocks ?? [];
  }

  protected rowChildren(block: KanbanBlock): KanbanBlock[] {
    return block.type === 'row' ? block.blocks : [];
  }

  protected typeLabel(type: KanbanBlockType): string {
    return TYPE_LABEL.get(type) ?? type;
  }

  protected summary(block: KanbanBlock): string {
    const b = block as unknown as Record<string, unknown>;
    return String(b['field'] ?? b['icon'] ?? b['renderer'] ?? b['nameField'] ?? '');
  }

  protected fieldsFor(type: KanbanBlockType): BlockFieldDef[] {
    return BLOCK_FIELDS[type];
  }

  // ---- seleção / árvore --------------------------------------------------------

  protected select(path: number[]): void {
    this.selectedPath.set(path);
    this.jsonError.set(null);
  }

  protected isSelected(path: number[]): boolean {
    const sel = this.selectedPath();
    return !!sel && sel.length === path.length && sel.every((v, i) => v === path[i]);
  }

  protected selectedIsRow(): boolean {
    return this.selectedBlock()?.type === 'row';
  }

  private blockAt(blocks: KanbanBlock[], path: number[]): KanbanBlock | null {
    const top = blocks[path[0]];
    if (!top) return null;
    if (path.length === 1) return top;
    return top.type === 'row' ? (top.blocks[path[1]] ?? null) : null;
  }

  /** Lista IRMÃ do caminho (raiz ou blocos de uma row) dentro do draft. */
  private siblingsAt(draft: { card?: { blocks: KanbanBlock[] } }, path: number[]): KanbanBlock[] | null {
    const blocks = draft.card?.blocks;
    if (!blocks) return null;
    if (path.length === 1) return blocks;
    const parent = blocks[path[0]];
    return parent?.type === 'row' ? parent.blocks : null;
  }

  protected add(intoSelectedRow: boolean): void {
    const block = blankBlock(this.newType());
    const rowPath = intoSelectedRow ? this.selectedPath() : null;
    this.store.update((d) => {
      d.card ??= { blocks: [] };
      if (rowPath) {
        const row = this.blockAt(d.card.blocks, rowPath);
        if (row?.type === 'row') {
          row.blocks.push(block);
          return;
        }
      }
      d.card.blocks.push(block);
    });
    if (rowPath) {
      const row = this.blockAt(this.blocks(), rowPath);
      this.select([...rowPath, (row?.type === 'row' ? row.blocks.length : 1) - 1]);
    } else {
      this.select([this.blocks().length - 1]);
    }
  }

  protected remove(path: number[]): void {
    this.store.update((d) => {
      this.siblingsAt(d as never, path)?.splice(path[path.length - 1], 1);
    });
    this.selectedPath.set(null);
  }

  /** Arraste (CDK): `parentPath` vazio = lista raiz; [i] = filhos da row i. */
  protected dropBlock(parentPath: number[], event: CdkDragDrop<unknown>): void {
    const { previousIndex, currentIndex } = event;
    if (previousIndex === currentIndex) return;
    this.move([...parentPath, previousIndex], currentIndex - previousIndex);
  }

  protected move(path: number[], delta: number): void {
    const index = path[path.length - 1];
    const target = index + delta;
    let moved = false;
    this.store.update((d) => {
      const siblings = this.siblingsAt(d as never, path);
      if (!siblings || target < 0 || target >= siblings.length) return;
      const [b] = siblings.splice(index, 1);
      siblings.splice(target, 0, b as KanbanBlock);
      moved = true;
    });
    if (moved && this.isSelected(path)) {
      this.select([...path.slice(0, -1), target]);
    }
  }

  // ---- leitura de propriedades ----------------------------------------------------

  protected str(block: KanbanBlock, key: string): string {
    const v = (block as unknown as Record<string, unknown>)[key];
    return typeof v === 'string' ? v : '';
  }

  protected num(block: KanbanBlock, key: string): number | null {
    const v = (block as unknown as Record<string, unknown>)[key];
    return typeof v === 'number' ? v : null;
  }

  protected bool(block: KanbanBlock, key: string): boolean {
    return (block as unknown as Record<string, unknown>)[key] === true;
  }

  protected csv(block: KanbanBlock, key: string): string {
    const v = (block as unknown as Record<string, unknown>)[key];
    return Array.isArray(v) ? v.join(' ') : typeof v === 'string' ? v : '';
  }

  protected json(block: KanbanBlock, key: string): string {
    const v = (block as unknown as Record<string, unknown>)[key];
    return v === undefined ? '' : JSON.stringify(v, null, 2);
  }

  protected facts(block: KanbanBlock): KanbanFact[] {
    return block.type === 'facts' ? block.items : [];
  }

  protected actions(block: KanbanBlock, key: string): KanbanCardAction[] {
    const v = (block as unknown as Record<string, unknown>)[key];
    return Array.isArray(v) ? (v as KanbanCardAction[]) : [];
  }

  protected hasCapability(block: KanbanBlock, cap: string): boolean {
    return block.type === 'items' && !!block.capabilities?.includes(cap as never);
  }

  protected whenColumns(action: KanbanCardAction): string {
    const col = action.when?.column;
    return Array.isArray(col) ? col.join(', ') : (col ?? '');
  }

  // ---- escrita de propriedades ------------------------------------------------------

  /** Escreve no bloco selecionado; undefined REMOVE a chave. */
  protected setProp(key: string, value: unknown): void {
    const path = this.selectedPath();
    if (!path) return;
    this.store.update((d) => {
      const block = this.blockAt(d.card?.blocks ?? [], path) as unknown as Record<string, unknown> | null;
      if (!block) return;
      if (value === undefined) delete block[key];
      else block[key] = value;
    });
  }

  protected setCsv(key: string, raw: string): void {
    const list = raw.split(/[\s,]+/).filter(Boolean);
    this.setProp(key, list.length ? list : undefined);
  }

  protected setJson(key: string, event: Event): void {
    const raw = (event.target as HTMLTextAreaElement).value.trim();
    if (!raw) {
      this.jsonError.set(null);
      this.setProp(key, undefined);
      return;
    }
    try {
      this.setProp(key, JSON.parse(raw));
      this.jsonError.set(null);
    } catch (e) {
      this.jsonError.set(`JSON inválido: ${(e as Error).message}`);
    }
  }

  protected toggleCapability(cap: string, enabled: boolean): void {
    const block = this.selectedBlock();
    if (block?.type !== 'items') return;
    const caps = new Set(block.capabilities ?? []);
    if (enabled) caps.add(cap as never);
    else caps.delete(cap as never);
    this.setProp('capabilities', caps.size ? [...caps] : undefined);
  }

  // ---- listas internas (facts / actions) --------------------------------------------

  protected addFact(key: string): void {
    this.mutateList<KanbanFact>(key, (list) => list.push({ field: 'campo' }));
  }

  protected setFact(index: number, prop: keyof KanbanFact, value: unknown): void {
    this.mutateList<KanbanFact>('items', (list) => {
      const fact = list[index] as unknown as Record<string, unknown> | undefined;
      if (!fact) return;
      if (value === undefined) delete fact[prop];
      else fact[prop] = value;
    });
  }

  protected addAction(key: string): void {
    this.mutateList<KanbanCardAction>(key, (list) =>
      list.push({ id: `acao-${list.length + 1}`, label: 'Ação' }),
    );
  }

  protected setAction(key: string, index: number, prop: keyof KanbanCardAction, value: unknown): void {
    this.mutateList<KanbanCardAction>(key, (list) => {
      const action = list[index] as unknown as Record<string, unknown> | undefined;
      if (!action) return;
      if (value === undefined) delete action[prop];
      else action[prop] = value;
    });
  }

  protected setActionWhen(key: string, index: number, raw: string): void {
    const columns = raw.split(/[\s,]+/).filter(Boolean);
    this.mutateList<KanbanCardAction>(key, (list) => {
      const action = list[index];
      if (!action) return;
      if (!columns.length) {
        if (action.when) delete action.when.column;
        if (action.when && !action.when.lane) delete action.when;
      } else {
        action.when = { ...(action.when ?? {}), column: columns.length === 1 ? columns[0] : columns };
      }
    });
  }

  protected removeListItem(key: string, index: number): void {
    this.mutateList(key, (list) => list.splice(index, 1));
  }

  private mutateList<T>(key: string, mutator: (list: T[]) => void): void {
    const path = this.selectedPath();
    if (!path) return;
    this.store.update((d) => {
      const block = this.blockAt(d.card?.blocks ?? [], path) as unknown as Record<string, unknown> | null;
      if (!block) return;
      block[key] ??= [];
      mutator(block[key] as T[]);
    });
  }

  // ---- geral -------------------------------------------------------------------------

  protected setDragHandle(value: boolean): void {
    this.store.update((d) => {
      d.card ??= { blocks: [] };
      if (value) d.card.dragHandle = true;
      else delete d.card.dragHandle;
    });
  }
}
