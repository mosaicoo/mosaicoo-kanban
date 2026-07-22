import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatMenuModule } from '@angular/material/menu';

import { BoardConfig, KanbanGroupDef, KanbanTransition } from '@mosaicoo/kanban/core';

import { DesignerStore, DraftAxis } from './designer-store';
import { MkbIcon } from './icon';

type AxisKey = 'columns' | 'lanes';

/**
 * Editor do PIPELINE: eixos (colunas/lanes — estáticos ou derivados),
 * regras de transição/nomeadas e ordenação.
 *
 * Visual: "linha de lista editável" do DS (§16 dos Componentes) — cada grupo
 * é um card em grid com acento de cor, alça, campos outline e controles de
 * ordem, como na tela 13a.
 */
@Component({
  selector: 'mkb-pipeline-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    FormsModule,
    MatMenuModule,
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    MkbIcon,
  ],
  styleUrl: './designer.css',
  template: `
    <!-- ======================= COLUNAS ======================= -->
    <ng-container
      *ngTemplateOutlet="axisEditor; context: { axis: store.columnsAxis(), key: 'columns' }"
    />

    <!-- ======================== LANES ======================== -->
    <div class="mkbd-feature">
      <mkb-icon name="rows" />
      <div>
        <div class="mkbd-feature-title">Lanes (swimlanes)</div>
        <div class="mkbd-feature-desc">Agrupa cartões em faixas horizontais por um eixo</div>
      </div>
      <label class="mkbd-switch">
        <input
          type="checkbox"
          [ngModel]="!!store.lanesAxis()"
          (ngModelChange)="toggleLanes($event)"
          aria-label="Usar lanes"
        />
      </label>
    </div>
    @if (store.lanesAxis(); as lanes) {
      <ng-container *ngTemplateOutlet="axisEditor; context: { axis: lanes, key: 'lanes' }" />
    }

    <!-- ================= EDITOR DE EIXO (template) ============ -->
    <ng-template #axisEditor let-axis="axis" let-key="key">
      <div class="mkbd-options">
        <label class="mkbd-field mkbd-field-select">
          <span class="mkbd-label">Modo</span>
          <select
            [ngModel]="axis.groups ? 'static' : 'derived'"
            (ngModelChange)="setAxisMode(key, $event)"
          >
            <option value="static">Estático (grupos)</option>
            <option value="derived">Derivado (dinâmico)</option>
          </select>
        </label>
        <label class="mkbd-field">
          <span class="mkbd-label">Campo do item</span>
          <input
            [ngModel]="axis.field ?? ''"
            (ngModelChange)="setAxisProp(key, 'field', $event || undefined)"
            [placeholder]="key === 'columns' ? 'column' : 'lane'"
          />
        </label>
        <label class="mkbd-field mkbd-field-select">
          <span class="mkbd-label">Ordenar grupos</span>
          <select
            [ngModel]="axis.sortGroups ?? ''"
            (ngModelChange)="setAxisProp(key, 'sortGroups', $event || undefined)"
          >
            <option value="">Ordem declarada</option>
            <option value="asc">Crescente</option>
            <option value="desc">Decrescente</option>
          </select>
        </label>
        @if (axis.groups) {
          <label class="mkbd-switch mkbd-switch-boxed">
            <input
              type="checkbox"
              [ngModel]="axis.reorderable ?? false"
              (ngModelChange)="setAxisProp(key, 'reorderable', $event || undefined)"
            />
            Reordenável
          </label>
        }
      </div>

      @if (axis.groups; as groups) {
        <div class="mkbd-section">
          <span class="mkbd-overline">{{ key === 'columns' ? 'Colunas' : 'Lanes' }}</span>
          <span class="mkbd-count">{{ groups.length }}</span>
        </div>

        <div class="mkbd-rows" cdkDropList (cdkDropListDropped)="dropGroup(key, $event)">
          @for (group of groups; track $index; let i = $index) {
            <div
              class="mkbd-row mkbd-row-group"
              cdkDrag
              cdkDragLockAxis="y"
              [cdkDragPreviewClass]="'mkbd-drag-preview'"
              [style.--mkbd-accent]="groupColor(group, i)"
            >
              <span
                class="mkbd-handle"
                cdkDragHandle
                [attr.aria-label]="'Arrastar ' + (group.title ?? group.id)"
              >
                <mkb-icon name="drag" />
              </span>

              <label class="mkbd-field mkbd-field-mono">
                <span class="mkbd-label">Id</span>
                <input [ngModel]="group.id" (ngModelChange)="setGroup(key, i, 'id', $event)" />
              </label>

              <label class="mkbd-field">
                <span class="mkbd-label">Título</span>
                <input
                  [ngModel]="group.title ?? ''"
                  (ngModelChange)="setGroup(key, i, 'title', $event || undefined)"
                />
              </label>

              <label class="mkbd-swatch" [title]="'Cor de ' + (group.title ?? group.id)">
                <input
                  type="color"
                  [ngModel]="groupColor(group, i)"
                  (ngModelChange)="setGroupColor(key, i, $event)"
                  [attr.aria-label]="'Cor de ' + (group.title ?? group.id)"
                />
                <span [style.background]="groupColor(group, i)"></span>
              </label>

              <label class="mkbd-field mkbd-field-optional">
                <span class="mkbd-label">WIP</span>
                <input
                  type="number"
                  min="0"
                  placeholder="∞"
                  [ngModel]="group.limit ?? null"
                  (ngModelChange)="setGroup(key, i, 'limit', $event === null || $event === '' ? undefined : +$event)"
                />
              </label>

              <div class="mkbd-row-ctrls">
                <label class="mkbd-check">
                  <input
                    type="checkbox"
                    [ngModel]="group.locked ?? false"
                    (ngModelChange)="setGroup(key, i, 'locked', $event || undefined)"
                  />
                  Travado
                </label>
                <button
                  class="mkbd-icon-btn"
                  type="button"
                  (click)="moveGroup(key, i, -1)"
                  [disabled]="i === 0"
                  aria-label="Mover para cima"
                >
                  <mkb-icon name="up" />
                </button>
                <button
                  class="mkbd-icon-btn"
                  type="button"
                  (click)="moveGroup(key, i, 1)"
                  [disabled]="i === groups.length - 1"
                  aria-label="Mover para baixo"
                >
                  <mkb-icon name="down" />
                </button>
                <button
                  class="mkbd-icon-btn mkbd-icon-btn-danger"
                  type="button"
                  (click)="removeGroup(key, i)"
                  aria-label="Remover grupo"
                >
                  <mkb-icon name="close" />
                </button>
              </div>
            </div>
          }
        </div>

        <button class="mkbd-add" type="button" (click)="addGroup(key)">
          <mkb-icon name="add" />
          Adicionar {{ key === 'columns' ? 'coluna' : 'lane' }}
        </button>
      }
    </ng-template>

    <!-- ======================= REGRAS ========================= -->
    <div class="mkbd-section">
      <span class="mkbd-overline">Regras de transição</span>
      @if (transitions().length) {
        <span class="mkbd-count">{{ transitions().length }}</span>
      }
    </div>
    <p class="mkbd-hint">
      Sem regras = qualquer transição é permitida. Com regras, só as listadas passam.
    </p>

    @if (transitions().length) {
      <div class="mkbd-rows">
        @for (t of transitions(); track $index; let i = $index) {
          <div class="mkbd-row mkbd-row-rule">
            <label class="mkbd-field mkbd-field-select">
              <span class="mkbd-label">De</span>
              <select [ngModel]="fromOf(t)" (ngModelChange)="setTransition(i, 'from', $event)">
                <option value="*">Qualquer</option>
                @for (id of columnIds(); track id) {
                  <option [value]="id">{{ id }}</option>
                }
              </select>
            </label>
            <!-- Multi-seleção como COMBOBOX: um <select multiple> além de
                 destoar do DS, receberia um array novo a cada ciclo em
                 [ngModel] e realimentava a detecção de mudanças (a tela
                 travava ao criar a regra). Aqui o estado são booleanos. -->
            <div class="mkbd-field mkbd-field-select mkbd-field-combo">
              <span class="mkbd-label">Para</span>
              <button
                type="button"
                class="mkbd-combo-btn"
                [matMenuTriggerFor]="toMenu"
                [class.mkbd-combo-empty]="!toOf(t).length"
              >
                {{ toSummary(t) }}
              </button>
            </div>
            <mat-menu #toMenu="matMenu">
              @for (id of columnIds(); track id) {
                <button
                  mat-menu-item
                  type="button"
                  role="menuitemcheckbox"
                  [attr.aria-checked]="isTo(t, id)"
                  (click)="toggleTo(i, id); $event.stopPropagation()"
                >
                  <span class="mkbd-menu-check" [class.mkbd-menu-check-on]="isTo(t, id)" aria-hidden="true"></span>
                  {{ id }}
                </button>
              }
            </mat-menu>
            <button
              class="mkbd-icon-btn mkbd-icon-btn-danger"
              type="button"
              (click)="removeTransition(i)"
              aria-label="Remover transição"
            >
              <mkb-icon name="close" />
            </button>
          </div>
        }
      </div>
    }
    <button class="mkbd-btn mkbd-btn-outline mkbd-btn-block" type="button" (click)="addTransition()">
      <mkb-icon name="add" />
      Adicionar transição
    </button>

    <div class="mkbd-section">
      <span class="mkbd-overline">Regras nomeadas</span>
    </div>
    <p class="mkbd-hint">Os nomes referenciam código registrado pelo host no KanbanRegistry.</p>
    <div class="mkbd-stack">
      <label class="mkbd-field mkbd-field-grow">
        <span class="mkbd-label">Regras de cartão (rule:*)</span>
        <input
          [ngModel]="namesOf('rules')"
          (ngModelChange)="setNames('rules', $event)"
          placeholder="rule:berco-livre, rule:sla"
        />
      </label>
      <label class="mkbd-field mkbd-field-grow">
        <span class="mkbd-label">Regras de itens (entryRules)</span>
        <input [ngModel]="namesOf('entryRules')" (ngModelChange)="setNames('entryRules', $event)" />
      </label>
    </div>

    <!-- ================== ORDENAÇÃO / GERAL ==================== -->
    <div class="mkbd-section">
      <span class="mkbd-overline">Ordenação e geral</span>
    </div>
    <div class="mkbd-stack">
      <label class="mkbd-switch mkbd-switch-boxed">
        <input type="checkbox" [ngModel]="!!config().sort" (ngModelChange)="toggleSort($event)" />
        Ordenar itens por campo
      </label>
      @if (config().sort; as sort) {
        <label class="mkbd-field">
          <span class="mkbd-label">Campo</span>
          <input [ngModel]="sort.field" (ngModelChange)="setSort('field', $event)" />
        </label>
        <label class="mkbd-field mkbd-field-select">
          <span class="mkbd-label">Direção</span>
          <select [ngModel]="sort.direction ?? 'asc'" (ngModelChange)="setSort('direction', $event)">
            <option value="asc">Crescente</option>
            <option value="desc">Decrescente</option>
          </select>
        </label>
      }
      <label class="mkbd-switch mkbd-switch-boxed">
        <input
          type="checkbox"
          [ngModel]="config().readOnly ?? false"
          (ngModelChange)="setReadOnly($event)"
        />
        Somente leitura
      </label>
    </div>
  `,
  styles: `
    :host { display: block; }
    /* grade da linha: alça · id · título · cor · WIP · controles (§16) */
    .mkbd-row-group {
      grid-template-columns: 22px minmax(0, 1.1fr) minmax(0, 1.3fr) 42px 76px auto;
    }
    .mkbd-row-rule {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.6fr) auto;
      border-left-color: var(--mkbd-border-strong);
    }
    .mkbd-btn-block { margin-top: 4px; }

    /* gatilho do combobox: mesma caixa dos campos, conteúdo alinhado */
    .mkbd-combo-btn {
      flex: 1;
      min-width: 0;
      height: 100%;
      padding: 0 16px 0 0;
      border: none;
      background: transparent;
      color: inherit;
      font: 400 12.5px var(--mkbd-font);
      text-align: left;
      cursor: pointer;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .mkbd-combo-btn:focus-visible { outline: none; }
    .mkbd-field-combo:has(.mkbd-combo-btn:focus-visible) {
      border-color: var(--mkbd-primary);
      box-shadow: var(--mkbd-focus-ring);
    }
    .mkbd-combo-empty { color: var(--mkbd-muted); }

    /* arraste da linha (CDK): a alça pega, a linha inteira acompanha */
    .mkbd-handle[cdkDragHandle] { cursor: grab; touch-action: none; }
    .mkbd-row.cdk-drag-preview {
      box-shadow: var(--elevation-3, 0 8px 30px rgba(20, 22, 30, 0.14));
      opacity: 0.96;
    }
    .mkbd-row.cdk-drag-placeholder { opacity: 0.35; }
    .mkbd-rows.cdk-drop-list-dragging .mkbd-row:not(.cdk-drag-placeholder) {
      transition: transform var(--mkbd-dur) var(--mkbd-ease);
    }

    /* Abaixo de md a linha vira card empilhado (nota de responsividade §16). */
    @media (max-width: 720px) {
      .mkbd-row-group {
        grid-template-columns: 22px minmax(0, 1fr) 42px 76px;
      }
      .mkbd-row-group .mkbd-row-ctrls { grid-column: 1 / -1; justify-content: flex-end; }
    }
  `,
})
export class MkbPipelineEditor {
  protected readonly store = inject(DesignerStore);
  protected readonly config = this.store.config;

  /** Cor default por posição — a paleta de dados do DS (--viz-*). */
  private static readonly PALETTE = ['#6f6a7c', '#2264c4', '#9a6b00', '#2e7d32', '#c62828', '#00897b'];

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

  /** Cor do grupo: `meta.color` do host ou a cor default da POSIÇÃO na lista
   * (só exibição — nada é gravado na config até o usuário escolher uma cor). */
  protected groupColor(group: KanbanGroupDef, index = 0): string {
    const color = group.meta?.['color'];
    if (typeof color === 'string') return color;
    const palette = MkbPipelineEditor.PALETTE;
    return palette[index % palette.length]!;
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
      groups?.push({ id: `grupo-${groups.length + 1}` });
    });
  }

  protected removeGroup(key: AxisKey, index: number): void {
    this.store.update((d) => this.draftAxis(d, key).groups?.splice(index, 1));
  }

  /** Arraste (CDK) — mesma reordenação das setas ↑↓, por posição absoluta. */
  protected dropGroup(key: AxisKey, event: CdkDragDrop<unknown>): void {
    const { previousIndex, currentIndex } = event;
    if (previousIndex === currentIndex) return;
    this.moveGroup(key, previousIndex, currentIndex - previousIndex);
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

  /** Resumo do combobox de destinos ("to" ausente = qualquer coluna). */
  protected toSummary(t: KanbanTransition): string {
    const list = this.toOf(t);
    if (!list.length) return 'Qualquer';
    if (list.length <= 2) return list.join(', ');
    return `${list.length} colunas`;
  }

  protected isTo(t: KanbanTransition, id: string): boolean {
    return this.toOf(t).includes(id);
  }

  /** Alterna um destino da transição (estado booleano, sem array em ngModel). */
  protected toggleTo(index: number, id: string): void {
    const current = this.toOf(this.transitions()[index] ?? {});
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    this.setTransition(index, 'to', next);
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
