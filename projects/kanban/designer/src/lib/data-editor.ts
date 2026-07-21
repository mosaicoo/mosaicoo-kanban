import { FormsModule } from '@angular/forms';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import { KanbanBlock, KanbanEntry, KanbanItem } from '@mosaicoo/kanban/core';

import { DesignerStore } from './designer-store';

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
  imports: [
    FormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    MatButtonModule,
    MatExpansionModule,
  ],
  template: `
    <h3 class="mkbd-h">Itens ({{ items().length }})</h3>
    <mat-accordion displayMode="flat" [multi]="false">
      @for (item of items(); track item.id; let i = $index) {
        <mat-expansion-panel class="mat-elevation-z0 mkbd-panel">
          <mat-expansion-panel-header>
            <mat-panel-title>{{ label(item) }}</mat-panel-title>
            <mat-panel-description>{{ position(item) }}</mat-panel-description>
          </mat-expansion-panel-header>

          <div class="mkbd-row">
            <mat-form-field appearance="outline" class="mkbd-slim">
              <mat-label>Id</mat-label>
              <input matInput [ngModel]="item.id" (ngModelChange)="setItemProp(i, 'id', $event)" />
            </mat-form-field>
            @if (columnIds().length) {
              <mat-form-field appearance="outline" class="mkbd-slim">
                <mat-label>Coluna ({{ columnField() }})</mat-label>
                <mat-select
                  [ngModel]="str(item, columnField())"
                  (ngModelChange)="setItemProp(i, columnField(), $event)"
                >
                  @for (id of columnIds(); track id) {
                    <mat-option [value]="id">{{ id }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            } @else {
              <mat-form-field appearance="outline" class="mkbd-slim">
                <mat-label>Coluna ({{ columnField() }})</mat-label>
                <input matInput [ngModel]="str(item, columnField())" (ngModelChange)="setItemProp(i, columnField(), $event)" />
              </mat-form-field>
            }
            @if (hasLanes()) {
              @if (laneIds().length) {
                <mat-form-field appearance="outline" class="mkbd-slim">
                  <mat-label>Lane ({{ laneField() }})</mat-label>
                  <mat-select [ngModel]="str(item, laneField())" (ngModelChange)="setItemProp(i, laneField(), $event)">
                    @for (id of laneIds(); track id) {
                      <mat-option [value]="id">{{ id }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
              } @else {
                <mat-form-field appearance="outline" class="mkbd-slim">
                  <mat-label>Lane ({{ laneField() }})</mat-label>
                  <input matInput [ngModel]="str(item, laneField())" (ngModelChange)="setItemProp(i, laneField(), $event)" />
                </mat-form-field>
              }
            }
          </div>

          <h4 class="mkbd-h4">Campos</h4>
          @for (key of freeFields(item); track key) {
            <div class="mkbd-row">
              <mat-form-field appearance="outline" class="mkbd-slim">
                <mat-label>Campo</mat-label>
                <input matInput [ngModel]="key" (change)="renameField(i, key, $event)" />
              </mat-form-field>
              <mat-form-field appearance="outline" class="mkbd-grow">
                <mat-label>Valor</mat-label>
                <input matInput [ngModel]="display(item, key)" (ngModelChange)="setItemProp(i, key, coerceValue($event))" />
              </mat-form-field>
              <button matIconButton type="button" (click)="removeField(i, key)" aria-label="Remover campo">✕</button>
            </div>
          }
          <button matButton type="button" (click)="addField(i)">+ Campo</button>

          @for (def of entryDefs(); track def.field) {
            <h4 class="mkbd-h4">Itens internos — {{ def.field }}</h4>
            @for (entry of entriesOf(item, def.field); track entry.id; let ei = $index) {
              <div class="mkbd-row">
                @if (def.checkField; as checkField) {
                  <mat-checkbox
                    [ngModel]="entry[checkField] === true"
                    (ngModelChange)="setEntryProp(i, def.field, ei, checkField, $event)"
                    aria-label="Concluído"
                  />
                }
                <mat-form-field appearance="outline" class="mkbd-grow">
                  <mat-label>{{ def.labelField }}</mat-label>
                  <input
                    matInput
                    [ngModel]="str(entry, def.labelField)"
                    (ngModelChange)="setEntryProp(i, def.field, ei, def.labelField, $event)"
                  />
                </mat-form-field>
                <button matIconButton type="button" (click)="removeEntry(i, def.field, ei)" aria-label="Remover item interno">✕</button>
              </div>
            }
            <button matButton type="button" (click)="addEntry(i, def)">+ Item interno</button>
          }

          <div class="mkbd-row mkbd-mt">
            <button matButton type="button" (click)="duplicateItem(i)">Duplicar</button>
            <button matButton type="button" (click)="removeItem(i)">Remover item</button>
          </div>
        </mat-expansion-panel>
      }
    </mat-accordion>
    <button matButton class="mkbd-mt" type="button" (click)="addItem()">+ Adicionar item</button>

    <h3 class="mkbd-h">Filtros iniciais (JSON)</h3>
    <p class="mkbd-hint">Array de KanbanFilter aplicado na criação do board; vazio remove.</p>
    <mat-form-field appearance="outline" class="mkbd-full">
      <mat-label>filters</mat-label>
      <textarea matInput rows="4" [value]="filtersJson()" (change)="setFilters($event)"></textarea>
      @if (filtersError(); as err) {
        <mat-hint class="mkbd-error">{{ err }}</mat-hint>
      }
    </mat-form-field>
  `,
  styles: `
    :host { display: block; }
    .mkbd-h { margin: 18px 0 8px; font-size: 13px; font-weight: 600; }
    .mkbd-h:first-child { margin-top: 0; }
    .mkbd-h4 { margin: 12px 0 6px; font-size: 12px; font-weight: 600; color: var(--mkb-muted, #6f6a7c); }
    .mkbd-hint { margin: 0 0 8px; font-size: 11.5px; color: var(--mkb-muted, #6f6a7c); }
    .mkbd-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 2px; }
    .mkbd-mt { margin-top: 10px; }
    .mkbd-slim { width: 180px; }
    .mkbd-grow { flex: 1; min-width: 180px; }
    .mkbd-full { width: 100%; }
    .mkbd-panel { border: 1px solid var(--mkb-border, #e3e0ea); border-radius: 8px !important; margin-bottom: 6px; }
    .mkbd-error { color: var(--mkb-danger, #b3261e); }
  `,
})
export class MkbDataEditor {
  protected readonly store = inject(DesignerStore);
  protected readonly config = this.store.config;
  protected readonly filtersError = signal<string | null>(null);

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
