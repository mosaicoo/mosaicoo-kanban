import { FormsModule } from '@angular/forms';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { KanbanBlock, KanbanEntry, KanbanItem } from '@mosaicoo/kanban/core';

import { MkbCombo, MkbComboOption } from './combo';
import { DesignerStore } from './designer-store';
import { MkbIcon } from './icon';

/** Blocos `items` do cartão que definem campos de ENTRIES no item. */
interface EntryFieldDef {
  field: string;
  labelField: string;
  checkField?: string;
}

/** Converte texto digitado no tipo mais provável (números e booleanos). */
function coerce(raw: string): unknown {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
  return raw;
}

/**
 * Editor de DADOS: os itens de exemplo do board (`config.items`), suas
 * entries (blocos `items` do cartão) e os filtros iniciais. São os dados
 * que viajam junto na exportação — no runtime real o host normalmente
 * substitui por um adapter.
 */
@Component({
  selector: 'mkb-data-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MkbCombo, MkbIcon],
  styleUrl: './designer.css',
  template: `
    <div class="mkbd-section">
      <span class="mkbd-overline">Itens</span>
      <span class="mkbd-count">{{ items().length }}</span>
    </div>

    <div class="mkbd-rows">
      @for (item of items(); track $index; let i = $index) {
        <div class="mkbd-row mkbd-item" [class.mkbd-row-selected]="expanded() === i">
          <div class="mkbd-item-head">
            <button
              class="mkbd-item-toggle"
              type="button"
              [attr.aria-expanded]="expanded() === i"
              (click)="toggle(i)"
            >
              <mkb-icon [name]="expanded() === i ? 'down' : 'expand'" />
              <span class="mkbd-item-title">{{ label(item) }}</span>
              <span class="mkbd-item-where">{{ position(item) }}</span>
            </button>
            <button class="mkbd-icon-btn" type="button" (click)="duplicateItem(i)" aria-label="Duplicar item">
              <mkb-icon name="add" />
            </button>
            <button
              class="mkbd-icon-btn mkbd-icon-btn-danger"
              type="button"
              (click)="removeItem(i)"
              aria-label="Remover item"
            >
              <mkb-icon name="close" />
            </button>
          </div>

          @if (expanded() === i) {
            <div class="mkbd-item-body">
              <div class="mkbd-stack">
                <label class="mkbd-field mkbd-field-mono">
                  <span class="mkbd-label">Id</span>
                  <input [ngModel]="item.id" (ngModelChange)="setItemProp(i, 'id', $event)" />
                </label>

                @if (columnOptions().length) {
                  <mkb-combo
                    [label]="'Coluna (' + columnField() + ')'"
                    [options]="columnOptions()"
                    [value]="str(item, columnField())"
                    (valueChange)="setItemProp(i, columnField(), $event)"
                  />
                } @else {
                  <label class="mkbd-field">
                    <span class="mkbd-label">Coluna ({{ columnField() }})</span>
                    <input
                      [ngModel]="str(item, columnField())"
                      (ngModelChange)="setItemProp(i, columnField(), $event)"
                    />
                  </label>
                }

                @if (hasLanes()) {
                  @if (laneOptions().length) {
                    <mkb-combo
                      [label]="'Lane (' + laneField() + ')'"
                      [options]="laneOptions()"
                      [value]="str(item, laneField())"
                      (valueChange)="setItemProp(i, laneField(), $event)"
                    />
                  } @else {
                    <label class="mkbd-field">
                      <span class="mkbd-label">Lane ({{ laneField() }})</span>
                      <input
                        [ngModel]="str(item, laneField())"
                        (ngModelChange)="setItemProp(i, laneField(), $event)"
                      />
                    </label>
                  }
                }
              </div>

              <div class="mkbd-subsection">
                <span class="mkbd-overline">Campos</span>
              </div>
              @for (key of freeFields(item); track key) {
                <div class="mkbd-stack mkbd-field-row">
                  <label class="mkbd-field mkbd-field-mono mkbd-field-sm">
                    <span class="mkbd-label">Campo</span>
                    <input [ngModel]="key" (change)="renameField(i, key, $event)" />
                  </label>
                  <label class="mkbd-field mkbd-field-grow">
                    <span class="mkbd-label">Valor</span>
                    <input
                      [ngModel]="display(item, key)"
                      (ngModelChange)="setItemProp(i, key, coerceValue($event))"
                    />
                  </label>
                  <button
                    class="mkbd-icon-btn mkbd-icon-btn-danger"
                    type="button"
                    (click)="removeField(i, key)"
                    aria-label="Remover campo"
                  >
                    <mkb-icon name="close" />
                  </button>
                </div>
              }
              <button class="mkbd-add mkbd-add-sm" type="button" (click)="addField(i)">
                <mkb-icon name="add" />
                Campo
              </button>

              @for (def of entryDefs(); track def.field) {
                <div class="mkbd-subsection">
                  <span class="mkbd-overline">Itens internos · {{ def.field }}</span>
                </div>
                @for (entry of entriesOf(item, def.field); track $index; let ei = $index) {
                  <div class="mkbd-stack mkbd-field-row">
                    @if (def.checkField; as checkField) {
                      <label class="mkbd-check">
                        <input
                          type="checkbox"
                          [ngModel]="entry[checkField] === true"
                          (ngModelChange)="setEntryProp(i, def.field, ei, checkField, $event)"
                        />
                        Feito
                      </label>
                    }
                    <label class="mkbd-field mkbd-field-grow">
                      <span class="mkbd-label">{{ def.labelField }}</span>
                      <input
                        [ngModel]="str(entry, def.labelField)"
                        (ngModelChange)="setEntryProp(i, def.field, ei, def.labelField, $event)"
                      />
                    </label>
                    <button
                      class="mkbd-icon-btn mkbd-icon-btn-danger"
                      type="button"
                      (click)="removeEntry(i, def.field, ei)"
                      aria-label="Remover item interno"
                    >
                      <mkb-icon name="close" />
                    </button>
                  </div>
                }
                <button class="mkbd-add mkbd-add-sm" type="button" (click)="addEntry(i, def)">
                  <mkb-icon name="add" />
                  Item interno
                </button>
              }
            </div>
          }
        </div>
      }
    </div>

    <button class="mkbd-add" type="button" (click)="addItem()">
      <mkb-icon name="add" />
      Adicionar item
    </button>

    <div class="mkbd-section">
      <span class="mkbd-overline">Filtros iniciais</span>
    </div>
    <p class="mkbd-hint">Array de KanbanFilter aplicado na criação do board; vazio remove.</p>
    <label class="mkbd-field mkbd-field-area mkbd-field-full">
      <span class="mkbd-label">filters (JSON)</span>
      <textarea rows="4" [value]="filtersJson()" (change)="setFilters($event)"></textarea>
    </label>
    @if (filtersError(); as err) {
      <p class="mkbd-error-text">{{ err }}</p>
    }
  `,
  styles: `
    :host { display: block; }
    .mkbd-item {
      display: block;
      padding: 0;
      border-left-color: var(--mkbd-border-strong);
    }
    .mkbd-item-head { display: flex; align-items: center; gap: 4px; padding: 6px 8px 6px 4px; }
    .mkbd-item-toggle {
      flex: 1;
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      padding: 6px 8px;
      border: none;
      border-radius: var(--mkbd-radius-sm);
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .mkbd-item-toggle:hover { background: var(--mkbd-panel-3); }
    .mkbd-item-toggle:focus-visible { outline: none; box-shadow: var(--mkbd-focus-ring); }
    .mkbd-item-toggle > mkb-icon { font-size: 18px; color: var(--mkbd-muted); }
    .mkbd-item-title {
      font-weight: 500;
      font-size: 12.5px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .mkbd-item-where {
      margin-left: auto;
      font: 500 10px var(--mkbd-font-mono);
      color: var(--mkbd-muted);
      background: var(--mkbd-panel-3);
      padding: 2px 8px;
      border-radius: var(--mkbd-radius-pill);
      white-space: nowrap;
    }
    .mkbd-item-body { padding: 4px 12px 14px; border-top: 1px solid var(--mkbd-border-soft); }
    .mkbd-item-body .mkbd-field > .mkbd-label { background: var(--mkbd-panel); }
    .mkbd-subsection { margin: 16px 0 10px; }
    .mkbd-field-row { margin-bottom: 10px; flex-wrap: nowrap; }
    .mkbd-add-sm { height: 34px; margin-top: 0; font-size: 12px; }
    .mkbd-error-text { margin: 6px 0 0; font-size: 11.5px; color: var(--mkbd-error); }
    .mkbd-field-full { width: 100%; }
  `,
})
export class MkbDataEditor {
  protected readonly store = inject(DesignerStore);
  protected readonly config = this.store.config;
  protected readonly filtersError = signal<string | null>(null);
  /** Índice do item aberto (acordeão de um por vez). */
  protected readonly expanded = signal<number | null>(null);

  protected toggle(index: number): void {
    this.expanded.update((current) => (current === index ? null : index));
  }

  protected items(): KanbanItem[] {
    return this.config().items ?? [];
  }

  protected columnField(): string {
    return this.store.columnsAxis().field ?? 'column';
  }

  protected laneField(): string {
    return this.store.lanesAxis()?.field ?? 'lane';
  }

  protected hasLanes(): boolean {
    return !!this.store.lanesAxis();
  }

  /** Opções derivadas da config — computed, para a referência ser estável. */
  protected readonly columnOptions = computed<MkbComboOption[]>(() =>
    (this.store.columnsAxis().groups ?? []).map((g) => ({
      value: g.id,
      label: g.title ? `${g.id} · ${g.title}` : g.id,
    })),
  );
  protected readonly laneOptions = computed<MkbComboOption[]>(() =>
    (this.store.lanesAxis()?.groups ?? []).map((g) => ({
      value: g.id,
      label: g.title ? `${g.id} · ${g.title}` : g.id,
    })),
  );

  protected columnIds(): string[] {
    return (this.store.columnsAxis().groups ?? []).map((g) => g.id);
  }

  protected laneIds(): string[] {
    return (this.store.lanesAxis()?.groups ?? []).map((g) => g.id);
  }

  protected label(item: KanbanItem): string {
    const title = item['title'] ?? item['titulo'] ?? item['name'];
    return typeof title === 'string' && title ? title : item.id;
  }

  protected position(item: KanbanItem): string {
    const col = this.str(item, this.columnField());
    const lane = this.hasLanes() ? this.str(item, this.laneField()) : '';
    return lane ? `${col} · ${lane}` : col;
  }

  protected str(record: KanbanItem | KanbanEntry, key: string): string {
    const v = record[key];
    return typeof v === 'string' ? v : v == null ? '' : String(v);
  }

  protected display(item: KanbanItem, key: string): string {
    const v = item[key];
    return typeof v === 'object' ? JSON.stringify(v) : String(v ?? '');
  }

  protected coerceValue(raw: string): unknown {
    return coerce(raw);
  }

  /** Campos livres do item: tudo menos id, eixos e campos de entries. */
  protected freeFields(item: KanbanItem): string[] {
    const reserved = new Set([
      'id',
      this.columnField(),
      this.laneField(),
      ...this.entryDefs().map((d) => d.field),
    ]);
    return Object.keys(item).filter((k) => !reserved.has(k));
  }

  /** Blocos `items` declarados no cartão (recursivo em rows). */
  protected entryDefs(): EntryFieldDef[] {
    const defs: EntryFieldDef[] = [];
    const walk = (blocks: KanbanBlock[]): void => {
      for (const block of blocks) {
        if (block.type === 'items') {
          defs.push({
            field: block.field,
            labelField: block.labelField ?? 'label',
            checkField: block.checkField,
          });
        } else if (block.type === 'row') {
          walk(block.blocks);
        }
      }
    };
    walk(this.config().card?.blocks ?? []);
    return defs;
  }

  protected entriesOf(item: KanbanItem, field: string): KanbanEntry[] {
    const v = item[field];
    return Array.isArray(v) ? (v as KanbanEntry[]) : [];
  }

  // ---- mutações de item ---------------------------------------------------------

  protected addItem(): void {
    const column = this.columnIds()[0] ?? 'todo';
    const lane = this.hasLanes() ? this.laneIds()[0] : undefined;
    this.store.update((d) => {
      d.items ??= [];
      const item: Record<string, unknown> = {
        id: `item-${d.items.length + 1}`,
        [this.columnField()]: column,
        title: 'Novo item',
      };
      if (lane) item[this.laneField()] = lane;
      d.items.push(item as KanbanItem);
    });
    this.expanded.set(this.items().length - 1);
  }

  protected duplicateItem(index: number): void {
    this.store.update((d) => {
      const source = d.items?.[index];
      if (!source || !d.items) return;
      const copy = structuredClone(source) as Record<string, unknown>;
      copy['id'] = `${source.id}-copia`;
      d.items.splice(index + 1, 0, copy as KanbanItem);
    });
  }

  protected removeItem(index: number): void {
    this.store.update((d) => d.items?.splice(index, 1));
    this.expanded.set(null);
  }

  protected setItemProp(index: number, key: string, value: unknown): void {
    this.store.update((d) => {
      const item = d.items?.[index] as Record<string, unknown> | undefined;
      if (!item) return;
      if (value === undefined || value === '') delete item[key];
      else item[key] = value;
    });
  }

  protected addField(index: number): void {
    this.store.update((d) => {
      const item = d.items?.[index] as Record<string, unknown> | undefined;
      if (!item) return;
      let n = 1;
      while (`campo-${n}` in item) n++;
      item[`campo-${n}`] = '';
    });
  }

  protected renameField(index: number, oldKey: string, event: Event): void {
    const newKey = (event.target as HTMLInputElement).value.trim();
    if (!newKey || newKey === oldKey) return;
    this.store.update((d) => {
      const item = d.items?.[index] as Record<string, unknown> | undefined;
      if (!item || newKey in item) return;
      item[newKey] = item[oldKey];
      delete item[oldKey];
    });
  }

  protected removeField(index: number, key: string): void {
    this.setItemProp(index, key, undefined);
  }

  // ---- entries -------------------------------------------------------------------

  protected addEntry(index: number, def: EntryFieldDef): void {
    this.store.update((d) => {
      const item = d.items?.[index] as Record<string, unknown> | undefined;
      if (!item) return;
      const list = (item[def.field] ??= []) as Record<string, unknown>[];
      const entry: Record<string, unknown> = {
        id: `entry-${list.length + 1}`,
        [def.labelField]: 'Novo item interno',
      };
      if (def.checkField) entry[def.checkField] = false;
      list.push(entry);
    });
  }

  protected setEntryProp(index: number, field: string, entryIndex: number, key: string, value: unknown): void {
    this.store.update((d) => {
      const item = d.items?.[index] as Record<string, unknown> | undefined;
      const list = item?.[field] as Record<string, unknown>[] | undefined;
      const entry = list?.[entryIndex];
      if (!entry) return;
      entry[key] = value;
    });
  }

  protected removeEntry(index: number, field: string, entryIndex: number): void {
    this.store.update((d) => {
      const item = d.items?.[index] as Record<string, unknown> | undefined;
      const list = item?.[field] as unknown[] | undefined;
      list?.splice(entryIndex, 1);
    });
  }

  // ---- filtros ---------------------------------------------------------------------

  protected filtersJson(): string {
    const filters = this.config().filters;
    return filters?.length ? JSON.stringify(filters, null, 2) : '';
  }

  protected setFilters(event: Event): void {
    const raw = (event.target as HTMLTextAreaElement).value.trim();
    if (!raw) {
      this.filtersError.set(null);
      this.store.update((d) => delete d.filters);
      return;
    }
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('esperado um ARRAY de filtros');
      this.filtersError.set(null);
      this.store.update((d) => (d.filters = parsed));
    } catch (e) {
      this.filtersError.set(`JSON inválido: ${(e as Error).message}`);
    }
  }
}
