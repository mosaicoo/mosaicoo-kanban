import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';

import {
  isFieldBlock,
  KanbanBlock,
  KanbanBlockType,
  KanbanCardAction,
  KanbanFact,
} from '@mosaicoo/kanban/core';

import { BLOCK_FIELDS, BLOCK_TYPE_LABELS, BlockFieldDef } from './design-meta';
import { DesignerStore } from './designer-store';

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
  imports: [
    NgTemplateOutlet,
    FormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatCheckboxModule,
    MatButtonModule,
  ],
  template: `
    <div class="mkbd-row">
      <mat-slide-toggle
        [ngModel]="config().card?.dragHandle ?? false"
        (ngModelChange)="setDragHandle($event)"
      >
        Arrastar só pela alça ⠿
      </mat-slide-toggle>
    </div>

    <h3 class="mkbd-h">Blocos do cartão</h3>
    <div class="mkbd-tree" role="tree" aria-label="Blocos do cartão">
      @for (block of blocks(); track $index; let i = $index) {
        <ng-container
          *ngTemplateOutlet="blockRow; context: { block, path: [i], siblings: blocks().length }"
        />
        @if (block.type === 'row') {
          @for (child of rowChildren(block); track $index; let j = $index) {
            <ng-container
              *ngTemplateOutlet="
                blockRow;
                context: { block: child, path: [i, j], siblings: rowChildren(block).length }
              "
            />
          }
        }
      } @empty {
        <p class="mkbd-hint">Nenhum bloco — o cartão renderiza vazio. Adicione abaixo.</p>
      }
    </div>

    <ng-template #blockRow let-block="block" let-path="path" let-siblings="siblings">
      <div
        class="mkbd-node"
        role="treeitem"
        tabindex="0"
        [class.mkbd-node-child]="path.length > 1"
        [class.mkbd-node-selected]="isSelected(path)"
        [attr.aria-selected]="isSelected(path)"
        (click)="select(path)"
        (keydown.enter)="select(path)"
      >
        <span class="mkbd-node-type">{{ typeLabel(block.type) }}</span>
        <span class="mkbd-node-summary">{{ summary(block) }}</span>
        <span class="mkbd-spacer"></span>
        <button matIconButton type="button" (click)="move(path, -1); $event.stopPropagation()" [disabled]="path[path.length - 1] === 0" aria-label="Subir bloco">↑</button>
        <button matIconButton type="button" (click)="move(path, 1); $event.stopPropagation()" [disabled]="path[path.length - 1] === siblings - 1" aria-label="Descer bloco">↓</button>
        <button matIconButton type="button" (click)="remove(path); $event.stopPropagation()" aria-label="Remover bloco">✕</button>
      </div>
    </ng-template>

    <div class="mkbd-row mkbd-mt">
      <mat-form-field appearance="outline" class="mkbd-slim">
        <mat-label>Tipo do novo bloco</mat-label>
        <mat-select [(ngModel)]="newType">
          @for (t of blockTypes; track t.type) {
            <mat-option [value]="t.type">{{ t.label }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      <button matButton type="button" (click)="add(false)">+ Adicionar</button>
      @if (selectedIsRow()) {
        <button matButton type="button" (click)="add(true)">+ Adicionar DENTRO da linha</button>
      }
    </div>

    @if (selectedBlock(); as block) {
      <h3 class="mkbd-h">Propriedades — {{ typeLabel(block.type) }}</h3>
      <div class="mkbd-props">
        @for (def of fieldsFor(block.type); track def.key) {
          @switch (def.kind) {
            @case ('text') {
              <mat-form-field appearance="outline" class="mkbd-slim">
                <mat-label>{{ def.label }}</mat-label>
                <input
                  matInput
                  [ngModel]="str(block, def.key)"
                  (ngModelChange)="setProp(def.key, $event || undefined)"
                />
                @if (def.hint) { <mat-hint>{{ def.hint }}</mat-hint> }
              </mat-form-field>
            }
            @case ('number') {
              <mat-form-field appearance="outline" class="mkbd-tiny">
                <mat-label>{{ def.label }}</mat-label>
                <input
                  matInput
                  type="number"
                  [ngModel]="num(block, def.key)"
                  (ngModelChange)="setProp(def.key, $event === null || $event === '' ? undefined : +$event)"
                />
              </mat-form-field>
            }
            @case ('toggle') {
              <mat-slide-toggle
                [ngModel]="bool(block, def.key)"
                (ngModelChange)="setProp(def.key, $event || undefined)"
              >
                {{ def.label }}
              </mat-slide-toggle>
            }
            @case ('select') {
              <mat-form-field appearance="outline" class="mkbd-slim">
                <mat-label>{{ def.label }}</mat-label>
                <mat-select
                  [ngModel]="str(block, def.key)"
                  (ngModelChange)="setProp(def.key, $event || undefined)"
                >
                  @for (opt of def.options; track opt) {
                    <mat-option [value]="opt">{{ opt || '—' }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }
            @case ('csv') {
              <mat-form-field appearance="outline" class="mkbd-grow">
                <mat-label>{{ def.label }}</mat-label>
                <input
                  matInput
                  [ngModel]="csv(block, def.key)"
                  (ngModelChange)="setCsv(def.key, $event)"
                />
              </mat-form-field>
            }
            @case ('json') {
              <mat-form-field appearance="outline" class="mkbd-full">
                <mat-label>{{ def.label }}</mat-label>
                <textarea
                  matInput
                  rows="4"
                  [value]="json(block, def.key)"
                  (change)="setJson(def.key, $event)"
                ></textarea>
                <mat-hint [class.mkbd-error]="jsonError()">
                  {{ jsonError() || def.hint || 'Objeto JSON; vazio remove.' }}
                </mat-hint>
              </mat-form-field>
            }
            @case ('capabilities') {
              <div class="mkbd-caps">
                <span class="mkbd-caps-label">{{ def.label }}:</span>
                @for (cap of allCapabilities; track cap) {
                  <mat-checkbox
                    [ngModel]="hasCapability(block, cap)"
                    (ngModelChange)="toggleCapability(cap, $event)"
                  >
                    {{ cap }}
                  </mat-checkbox>
                }
              </div>
            }
            @case ('facts') {
              <div class="mkbd-sub">
                <span class="mkbd-caps-label">{{ def.label }}</span>
                @for (fact of facts(block); track $index; let fi = $index) {
                  <div class="mkbd-subrow">
                    <mat-form-field appearance="outline" class="mkbd-tiny2">
                      <mat-label>Campo</mat-label>
                      <input matInput [ngModel]="fact.field" (ngModelChange)="setFact(fi, 'field', $event)" />
                    </mat-form-field>
                    <mat-form-field appearance="outline" class="mkbd-tiny2">
                      <mat-label>Ícone</mat-label>
                      <input matInput [ngModel]="fact.icon ?? ''" (ngModelChange)="setFact(fi, 'icon', $event || undefined)" />
                    </mat-form-field>
                    <mat-form-field appearance="outline" class="mkbd-tiny2">
                      <mat-label>Rótulo</mat-label>
                      <input matInput [ngModel]="fact.label ?? ''" (ngModelChange)="setFact(fi, 'label', $event || undefined)" />
                    </mat-form-field>
                    <mat-form-field appearance="outline" class="mkbd-tiny2">
                      <mat-label>Prefixo</mat-label>
                      <input matInput [ngModel]="fact.prefix ?? ''" (ngModelChange)="setFact(fi, 'prefix', $event || undefined)" />
                    </mat-form-field>
                    <mat-form-field appearance="outline" class="mkbd-tiny2">
                      <mat-label>Sufixo</mat-label>
                      <input matInput [ngModel]="fact.suffix ?? ''" (ngModelChange)="setFact(fi, 'suffix', $event || undefined)" />
                    </mat-form-field>
                    <button matIconButton type="button" (click)="removeListItem(def.key, fi)" aria-label="Remover fato">✕</button>
                  </div>
                }
                <button matButton type="button" (click)="addFact(def.key)">+ Fato</button>
              </div>
            }
            @case ('card-actions') {
              <div class="mkbd-sub">
                <span class="mkbd-caps-label">{{ def.label }}</span>
                @for (action of actions(block, def.key); track $index; let ai = $index) {
                  <div class="mkbd-subrow">
                    <mat-form-field appearance="outline" class="mkbd-tiny2">
                      <mat-label>Id</mat-label>
                      <input matInput [ngModel]="action.id" (ngModelChange)="setAction(def.key, ai, 'id', $event)" />
                    </mat-form-field>
                    <mat-form-field appearance="outline" class="mkbd-tiny2">
                      <mat-label>Rótulo</mat-label>
                      <input matInput [ngModel]="action.label" (ngModelChange)="setAction(def.key, ai, 'label', $event)" />
                    </mat-form-field>
                    <mat-form-field appearance="outline" class="mkbd-tiny2">
                      <mat-label>Ícone</mat-label>
                      <input matInput [ngModel]="action.icon ?? ''" (ngModelChange)="setAction(def.key, ai, 'icon', $event || undefined)" />
                    </mat-form-field>
                    <mat-form-field appearance="outline" class="mkbd-tiny2">
                      <mat-label>Tom</mat-label>
                      <mat-select [ngModel]="action.tone ?? ''" (ngModelChange)="setAction(def.key, ai, 'tone', $event || undefined)">
                        @for (tone of tones; track tone) {
                          <mat-option [value]="tone">{{ tone || '—' }}</mat-option>
                        }
                      </mat-select>
                    </mat-form-field>
                    <mat-form-field appearance="outline" class="mkbd-tiny2">
                      <mat-label>Só nas colunas</mat-label>
                      <input
                        matInput
                        placeholder="col-a, col-b"
                        [ngModel]="whenColumns(action)"
                        (ngModelChange)="setActionWhen(def.key, ai, $event)"
                      />
                    </mat-form-field>
                    <button matIconButton type="button" (click)="removeListItem(def.key, ai)" aria-label="Remover ação">✕</button>
                  </div>
                }
                <button matButton type="button" (click)="addAction(def.key)">+ Ação</button>
              </div>
            }
          }
        }
      </div>
    } @else {
      <p class="mkbd-hint mkbd-mt">Selecione um bloco para editar as propriedades.</p>
    }
  `,
  styles: `
    :host { display: block; }
    .mkbd-h { margin: 18px 0 8px; font-size: 13px; font-weight: 600; }
    .mkbd-hint { font-size: 11.5px; color: var(--mkb-muted, #6f6a7c); }
    .mkbd-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    .mkbd-mt { margin-top: 12px; }
    .mkbd-tree { display: flex; flex-direction: column; gap: 3px; }
    .mkbd-node { display: flex; align-items: center; gap: 8px; padding: 3px 10px; border: 1px solid var(--mkb-border, #e3e0ea); border-radius: 8px; cursor: pointer; background: var(--mkb-card-bg, #fff); }
    .mkbd-node:focus-visible { outline: 2px solid var(--mkb-accent, #5e35b1); outline-offset: 1px; }
    .mkbd-node-child { margin-left: 26px; }
    .mkbd-node-selected { border-color: var(--mkb-accent, #5e35b1); box-shadow: inset 2px 0 0 var(--mkb-accent, #5e35b1); }
    .mkbd-node-type { font-size: 12px; font-weight: 600; }
    .mkbd-node-summary { font-size: 11.5px; color: var(--mkb-muted, #6f6a7c); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mkbd-spacer { flex: 1; }
    .mkbd-props { display: flex; flex-wrap: wrap; gap: 18px 10px; align-items: center; }
    .mkbd-slim { width: 200px; }
    .mkbd-tiny { width: 110px; }
    .mkbd-tiny2 { width: 130px; }
    .mkbd-grow { flex: 1; min-width: 220px; }
    .mkbd-full { width: 100%; }
    .mkbd-caps, .mkbd-sub { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; width: 100%; }
    .mkbd-sub { flex-direction: column; align-items: stretch; gap: 4px; }
    .mkbd-subrow { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .mkbd-caps-label { font-size: 12px; color: var(--mkb-muted, #6f6a7c); }
    .mkbd-error { color: var(--mkb-danger, #b3261e); }
  `,
})
export class MkbCardEditor {
  protected readonly store = inject(DesignerStore);
  protected readonly config = this.store.config;

  protected readonly blockTypes = BLOCK_TYPE_LABELS;
  protected readonly tones = ['', 'neutral', 'info', 'success', 'warning', 'danger'];
  protected readonly allCapabilities = ['check', 'reorder', 'move-across', 'action'] as const;

  protected newType: KanbanBlockType = 'text';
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
    const block = blankBlock(this.newType);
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
