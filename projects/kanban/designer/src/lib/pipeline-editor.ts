import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';

import {
  BoardConfig,
  KanbanGroupDef,
  KanbanTransition,
} from '@mosaicoo/kanban/core';

import { DesignerStore, DraftAxis } from './designer-store';

type AxisKey = 'columns' | 'lanes';

/**
 * Editor do PIPELINE: eixos (colunas/lanes — estáticos ou derivados),
 * regras de transição/nomeadas e ordenação. Todos os recursos flexíveis
 * do BoardConfig fora do cartão.
 */
@Component({
  selector: 'mkb-pipeline-editor',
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
    MatExpansionModule,
  ],
  template: `
    <!-- ======================= COLUNAS ======================= -->
    <h3 class="mkbd-h">Colunas</h3>
    <ng-container
      *ngTemplateOutlet="axisEditor; context: { axis: store.columnsAxis(), key: 'columns' }"
    />

    <!-- ======================= LANES ========================= -->
    <h3 class="mkbd-h">
      Lanes (swimlanes)
      <mat-slide-toggle
        [ngModel]="!!store.lanesAxis()"
        (ngModelChange)="toggleLanes($event)"
        aria-label="Usar lanes"
      />
    </h3>
    @if (store.lanesAxis(); as lanes) {
      <ng-container *ngTemplateOutlet="axisEditor; context: { axis: lanes, key: 'lanes' }" />
    }

    <!-- ================= EDITOR DE EIXO (template) ============ -->
    <ng-template #axisEditor let-axis="axis" let-key="key">
      <div class="mkbd-row">
        <mat-form-field appearance="outline" class="mkbd-slim">
          <mat-label>Modo</mat-label>
          <mat-select
            [ngModel]="axis.groups ? 'static' : 'derived'"
            (ngModelChange)="setAxisMode(key, $event)"
          >
            <mat-option value="static">Estático (grupos declarados)</mat-option>
            <mat-option value="derived">Derivado (agrupamento dinâmico)</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline" class="mkbd-slim">
          <mat-label>Campo do item</mat-label>
          <input
            matInput
            [ngModel]="axis.field ?? ''"
            (ngModelChange)="setAxisProp(key, 'field', $event || undefined)"
            [placeholder]="key === 'columns' ? 'column' : 'lane'"
          />
        </mat-form-field>
        <mat-form-field appearance="outline" class="mkbd-slim">
          <mat-label>Ordenar grupos</mat-label>
          <mat-select
            [ngModel]="axis.sortGroups ?? ''"
            (ngModelChange)="setAxisProp(key, 'sortGroups', $event || undefined)"
          >
            <mat-option value="">Ordem declarada / de aparição</mat-option>
            <mat-option value="asc">Crescente</mat-option>
            <mat-option value="desc">Decrescente</mat-option>
          </mat-select>
        </mat-form-field>
        @if (axis.groups) {
          <mat-slide-toggle
            [ngModel]="axis.reorderable ?? false"
            (ngModelChange)="setAxisProp(key, 'reorderable', $event || undefined)"
          >
            Reordenável (arrastar)
          </mat-slide-toggle>
        }
      </div>

      @if (axis.groups; as groups) {
        <div class="mkbd-groups">
          @for (group of groups; track $index; let i = $index) {
            <div class="mkbd-group">
              <mat-form-field appearance="outline" class="mkbd-slim">
                <mat-label>Id</mat-label>
                <input matInput [ngModel]="group.id" (ngModelChange)="setGroup(key, i, 'id', $event)" />
              </mat-form-field>
              <mat-form-field appearance="outline" class="mkbd-slim">
                <mat-label>Título</mat-label>
                <input matInput [ngModel]="group.title ?? ''" (ngModelChange)="setGroup(key, i, 'title', $event || undefined)" />
              </mat-form-field>
              <label class="mkbd-color">
                Cor
                <input
                  type="color"
                  [ngModel]="groupColor(group)"
                  (ngModelChange)="setGroupColor(key, i, $event)"
                />
              </label>
              <mat-form-field appearance="outline" class="mkbd-tiny">
                <mat-label>WIP</mat-label>
                <input
                  matInput
                  type="number"
                  min="0"
                  [ngModel]="group.limit ?? null"
                  (ngModelChange)="setGroup(key, i, 'limit', $event === null || $event === '' ? undefined : +$event)"
                />
              </mat-form-field>
              <mat-checkbox
                [ngModel]="group.locked ?? false"
                (ngModelChange)="setGroup(key, i, 'locked', $event || undefined)"
              >
                Travado
              </mat-checkbox>
              <span class="mkbd-spacer"></span>
              <button matIconButton type="button" (click)="moveGroup(key, i, -1)" [disabled]="i === 0" aria-label="Subir">↑</button>
              <button matIconButton type="button" (click)="moveGroup(key, i, 1)" [disabled]="i === groups.length - 1" aria-label="Descer">↓</button>
              <button matIconButton type="button" (click)="removeGroup(key, i)" aria-label="Remover grupo">✕</button>
            </div>
          }
          <button matButton type="button" (click)="addGroup(key)">+ Adicionar {{ key === 'columns' ? 'coluna' : 'lane' }}</button>
        </div>
      }
    </ng-template>

    <!-- ======================= REGRAS ========================= -->
    <h3 class="mkbd-h">Regras de transição (colunas)</h3>
    <p class="mkbd-hint">
      Sem linhas = qualquer transição é permitida. Com linhas, SÓ as listadas passam.
    </p>
    @for (t of transitions(); track $index; let i = $index) {
      <div class="mkbd-row">
        <mat-form-field appearance="outline" class="mkbd-slim">
          <mat-label>De</mat-label>
          <mat-select [ngModel]="fromOf(t)" (ngModelChange)="setTransition(i, 'from', $event)">
            <mat-option value="*">Qualquer</mat-option>
            @for (id of columnIds(); track id) {
              <mat-option [value]="id">{{ id }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline" class="mkbd-grow">
          <mat-label>Para</mat-label>
          <mat-select multiple [ngModel]="toOf(t)" (ngModelChange)="setTransition(i, 'to', $event)">
            @for (id of columnIds(); track id) {
              <mat-option [value]="id">{{ id }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <button matIconButton type="button" (click)="removeTransition(i)" aria-label="Remover transição">✕</button>
      </div>
    }
    <button matButton type="button" (click)="addTransition()">+ Adicionar transição</button>

    <div class="mkbd-row mkbd-mt">
      <mat-form-field appearance="outline" class="mkbd-grow">
        <mat-label>Regras nomeadas de cartão (rule:*)</mat-label>
        <input
          matInput
          [ngModel]="namesOf('rules')"
          (ngModelChange)="setNames('rules', $event)"
          placeholder="rule:berco-livre, rule:sla"
        />
      </mat-form-field>
      <mat-form-field appearance="outline" class="mkbd-grow">
        <mat-label>Regras nomeadas de itens (entryRules)</mat-label>
        <input matInput [ngModel]="namesOf('entryRules')" (ngModelChange)="setNames('entryRules', $event)" />
      </mat-form-field>
    </div>
    <p class="mkbd-hint">Os nomes referenciam código registrado pelo host no KanbanRegistry.</p>

    <!-- ================== ORDENAÇÃO / GERAL ==================== -->
    <h3 class="mkbd-h">Ordenação e geral</h3>
    <div class="mkbd-row">
      <mat-slide-toggle [ngModel]="!!config().sort" (ngModelChange)="toggleSort($event)">
        Ordenar itens por campo
      </mat-slide-toggle>
      @if (config().sort; as sort) {
        <mat-form-field appearance="outline" class="mkbd-slim">
          <mat-label>Campo</mat-label>
          <input matInput [ngModel]="sort.field" (ngModelChange)="setSort('field', $event)" />
        </mat-form-field>
        <mat-form-field appearance="outline" class="mkbd-slim">
          <mat-label>Direção</mat-label>
          <mat-select [ngModel]="sort.direction ?? 'asc'" (ngModelChange)="setSort('direction', $event)">
            <mat-option value="asc">Crescente</mat-option>
            <mat-option value="desc">Decrescente</mat-option>
          </mat-select>
        </mat-form-field>
      }
      <mat-slide-toggle
        [ngModel]="config().readOnly ?? false"
        (ngModelChange)="setReadOnly($event)"
      >
        Somente leitura
      </mat-slide-toggle>
    </div>
  `,
  styles: `
    :host { display: block; }
    .mkbd-h { margin: 18px 0 8px; font-size: 13px; font-weight: 600; display: flex; align-items: center; gap: 12px; }
    .mkbd-h:first-child { margin-top: 0; }
    .mkbd-hint { margin: 0 0 8px; font-size: 11.5px; color: var(--mkb-muted, #6f6a7c); }
    .mkbd-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    .mkbd-mt { margin-top: 10px; }
    .mkbd-groups { display: flex; flex-direction: column; gap: 4px; }
    .mkbd-group { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 4px 8px; border: 1px dashed var(--mkb-border, #e3e0ea); border-radius: 8px; }
    .mkbd-slim { width: 170px; }
    .mkbd-tiny { width: 90px; }
    .mkbd-grow { flex: 1; min-width: 200px; }
    .mkbd-spacer { flex: 1; }
    .mkbd-color { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--mkb-muted, #6f6a7c); }
    .mkbd-color input { width: 34px; height: 28px; border: none; background: none; padding: 0; cursor: pointer; }
  `,
})
export class MkbPipelineEditor {
  protected readonly store = inject(DesignerStore);
  protected readonly config = this.store.config;

  protected columnIds(): string[] {
    return (this.store.columnsAxis().groups ?? []).map((g) => g.id);
  }

  // ---- eixos -----------------------------------------------------------------

  protected toggleLanes(enabled: boolean): void {
    this.store.update((d) => {
      if (enabled) {
        d.lanes = { groups: [{ id: 'lane-1', title: 'Lane 1' }] };
      } else {
        delete d.lanes;
      }
    });
  }

  protected setAxisMode(key: AxisKey, mode: 'static' | 'derived'): void {
    this.store.update((d) => {
      const axis = this.draftAxis(d, key);
      if (mode === 'derived') {
        delete axis.groups;
        delete axis.reorderable;
        axis.field ||= key === 'columns' ? 'column' : 'lane';
      } else {
        axis.groups ??= [{ id: 'grupo-1', title: 'Grupo 1' }];
      }
    });
  }

  protected setAxisProp(key: AxisKey, prop: 'field' | 'sortGroups' | 'reorderable', value: unknown): void {
    this.store.update((d) => {
      const axis = this.draftAxis(d, key) as unknown as Record<string, unknown>;
      if (value === undefined) delete axis[prop];
      else axis[prop] = value;
    });
  }

  protected setGroup(key: AxisKey, index: number, prop: keyof KanbanGroupDef, value: unknown): void {
    this.store.update((d) => {
      const group = this.draftAxis(d, key).groups?.[index] as unknown as Record<string, unknown> | undefined;
      if (!group) return;
      if (value === undefined) delete group[prop];
      else group[prop] = value;
    });
  }

  protected groupColor(group: KanbanGroupDef): string {
    const c = group.meta?.['color'];
    return typeof c === 'string' ? c : '#efedf3';
  }

  protected setGroupColor(key: AxisKey, index: number, color: string): void {
    this.store.update((d) => {
      const group = this.draftAxis(d, key).groups?.[index];
      if (!group) return;
      group.meta = { ...(group.meta ?? {}), color };
    });
  }

  protected addGroup(key: AxisKey): void {
    this.store.update((d) => {
      const groups = this.draftAxis(d, key).groups;
      groups?.push({ id: `grupo-${(groups.length + 1)}` });
    });
  }

  protected removeGroup(key: AxisKey, index: number): void {
    this.store.update((d) => this.draftAxis(d, key).groups?.splice(index, 1));
  }

  protected moveGroup(key: AxisKey, index: number, delta: number): void {
    this.store.update((d) => {
      const groups = this.draftAxis(d, key).groups;
      if (!groups) return;
      const target = index + delta;
      if (target < 0 || target >= groups.length) return;
      const [g] = groups.splice(index, 1);
      groups.splice(target, 0, g as KanbanGroupDef);
    });
  }

  private draftAxis(d: BoardConfig, key: AxisKey): DraftAxis {
    if (key === 'lanes') {
      d.lanes ??= {};
      if (Array.isArray(d.lanes)) d.lanes = { groups: d.lanes as KanbanGroupDef[] };
      return d.lanes as DraftAxis;
    }
    if (Array.isArray(d.columns)) d.columns = { groups: d.columns as KanbanGroupDef[] };
    return d.columns as DraftAxis;
  }

  // ---- regras ----------------------------------------------------------------

  protected transitions(): KanbanTransition[] {
    return this.config().rules?.transitions ?? [];
  }

  protected fromOf(t: KanbanTransition): string {
    return typeof t.from === 'string' ? t.from : Array.isArray(t.from) ? (t.from[0] ?? '*') : '*';
  }

  protected toOf(t: KanbanTransition): string[] {
    return typeof t.to === 'string' ? [t.to] : (t.to ?? []);
  }

  protected addTransition(): void {
    this.store.update((d) => {
      d.rules ??= {};
      d.rules.transitions ??= [];
      d.rules.transitions.push({});
    });
  }

  protected removeTransition(index: number): void {
    this.store.update((d) => {
      d.rules?.transitions?.splice(index, 1);
      if (d.rules?.transitions?.length === 0) delete d.rules.transitions;
    });
  }

  protected setTransition(index: number, side: 'from' | 'to', value: string | string[]): void {
    this.store.update((d) => {
      const t = d.rules?.transitions?.[index] as unknown as Record<string, unknown> | undefined;
      if (!t) return;
      if (side === 'from') {
        if (value === '*') delete t['from'];
        else t['from'] = value;
      } else {
        const list = value as string[];
        if (!list.length) delete t['to'];
        else t['to'] = list.length === 1 ? list[0] : list;
      }
    });
  }

  protected namesOf(key: 'rules' | 'entryRules'): string {
    return (this.config().rules?.[key] ?? []).join(', ');
  }

  protected setNames(key: 'rules' | 'entryRules', csv: string): void {
    const names = csv.split(/[\s,]+/).filter(Boolean);
    this.store.update((d) => {
      d.rules ??= {};
      if (names.length) d.rules[key] = names;
      else delete d.rules[key];
    });
  }

  // ---- ordenação / geral -------------------------------------------------------

  protected toggleSort(enabled: boolean): void {
    this.store.update((d) => {
      if (enabled) d.sort = { field: 'title', direction: 'asc' };
      else delete d.sort;
    });
  }

  protected setSort(prop: 'field' | 'direction', value: string): void {
    this.store.update((d) => {
      if (!d.sort) return;
      if (prop === 'field') d.sort.field = value;
      else d.sort.direction = value as 'asc' | 'desc';
    });
  }

  protected setReadOnly(value: boolean): void {
    this.store.update((d) => {
      if (value) d.readOnly = true;
      else delete d.readOnly;
    });
  }
}
