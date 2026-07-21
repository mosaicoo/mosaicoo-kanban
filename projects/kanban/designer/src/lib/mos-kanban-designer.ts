import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  OnDestroy,
  output,
  signal,
  untracked,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatTabsModule } from '@angular/material/tabs';

import { BoardConfig, KanbanRegistry, ValidationIssue } from '@mosaicoo/kanban/core';
import { MosKanbanBoard } from '@mosaicoo/kanban/ui';

import { MkbCardEditor } from './card-editor';
import { MkbDataEditor } from './data-editor';
import { DesignerStore, KanbanDesignTheme } from './designer-store';
import { MkbPipelineEditor } from './pipeline-editor';
import { MkbThemeEditor } from './theme-editor';

/**
 * Designer do Board — tela OPT-IN (entry point isolado
 * `@mosaicoo/kanban/designer`): edita visualmente o BoardConfig (pipeline,
 * cartão, dados, tema) com preview ao vivo e importa/exporta no formato que
 * o kanban consome em runtime. Exige @angular/material + @angular/forms
 * (peers opcionais do pacote — quem não usa o designer não paga por eles).
 */
@Component({
  selector: 'mos-kanban-designer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [DesignerStore],
  imports: [
    MatTabsModule,
    MatButtonModule,
    MosKanbanBoard,
    MkbPipelineEditor,
    MkbCardEditor,
    MkbDataEditor,
    MkbThemeEditor,
  ],
  template: `
    <div class="mkbd-toolbar">
      <span class="mkbd-title">Designer do Board</span>
      @if (store.errors().length; as count) {
        <span class="mkbd-chip mkbd-chip-error" role="status">{{ count }} erro(s)</span>
      } @else {
        <span class="mkbd-chip mkbd-chip-ok" role="status">Config válida</span>
      }
      <span class="mkbd-spacer"></span>
      <button matButton type="button" (click)="fileInput.click()">Importar</button>
      <input
        #fileInput
        type="file"
        accept=".json,application/json"
        hidden
        (change)="onImportFile($event)"
      />
      <button matButton type="button" (click)="exportConfig()">Exportar config</button>
      <button matButton type="button" (click)="exportDesign()">Exportar design</button>
      <button matButton type="button" (click)="exportCss()" [disabled]="!hasTheme()">Exportar CSS</button>
      @if (storageKey()) {
        <button matButton type="button" (click)="clearDraft()">Limpar rascunho</button>
      }
    </div>

    @if (importErrors().length) {
      <div class="mkbd-import-errors" role="alert">
        <strong>Importação rejeitada:</strong>
        <ul>
          @for (issue of importErrors(); track $index) {
            <li><code>{{ issue.path }}</code> {{ issue.message }}</li>
          }
        </ul>
        <button matButton type="button" (click)="importErrors.set([])">Fechar</button>
      </div>
    }

    <div class="mkbd-body">
      <div class="mkbd-editors">
        <mat-tab-group stretchTabs="false" animationDuration="0ms">
          <mat-tab label="Pipeline"><mkb-pipeline-editor /></mat-tab>
          <mat-tab label="Cartão"><mkb-card-editor /></mat-tab>
          <mat-tab label="Dados"><mkb-data-editor /></mat-tab>
          <mat-tab label="Tema"><mkb-theme-editor /></mat-tab>
          <mat-tab label="JSON">
            <p class="mkbd-hint">
              BoardConfig ao vivo. Edite e aplique — inválido não substitui o design atual.
            </p>
            <textarea
              class="mkbd-json"
              rows="24"
              spellcheck="false"
              [value]="store.exportConfigJson()"
              #jsonArea
            ></textarea>
            <button matButton type="button" (click)="applyJson(jsonArea)">Aplicar JSON</button>
          </mat-tab>
        </mat-tab-group>
      </div>

      <div class="mkbd-preview">
        <div class="mkbd-preview-head">
          <span>Preview ao vivo</span>
          @if (store.errors().length) {
            <span class="mkbd-hint">mostrando a última config válida</span>
          }
        </div>
        @if (store.errors().length) {
          <ul class="mkbd-issues">
            @for (issue of store.errors(); track $index) {
              <li><code>{{ issue.path }}</code> {{ issue.message }}</li>
            }
          </ul>
        }
        <div class="mkbd-preview-board" [style]="store.themeStyle()">
          <mos-kanban-board [board]="store.previewBoard()" />
        </div>
      </div>
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; height: 100%; min-height: 0; font-family: var(--mkb-font, inherit); }
    .mkbd-toolbar { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-bottom: 1px solid var(--mkb-border, #e3e0ea); flex-wrap: wrap; }
    .mkbd-title { font-size: 14px; font-weight: 600; }
    .mkbd-chip { font-size: 11px; padding: 2px 10px; border-radius: 999px; }
    .mkbd-chip-ok { background: color-mix(in srgb, var(--mkb-success, #1b6e3c) 12%, transparent); color: var(--mkb-success, #1b6e3c); }
    .mkbd-chip-error { background: color-mix(in srgb, var(--mkb-danger, #b3261e) 12%, transparent); color: var(--mkb-danger, #b3261e); }
    .mkbd-spacer { flex: 1; }
    .mkbd-import-errors { margin: 8px 12px; padding: 8px 12px; border: 1px solid var(--mkb-danger, #b3261e); border-radius: 8px; font-size: 12px; }
    .mkbd-import-errors ul { margin: 4px 0; padding-left: 18px; }
    .mkbd-body { display: flex; flex: 1; min-height: 0; }
    .mkbd-editors { flex: 1 1 46%; min-width: 340px; overflow: auto; padding: 8px 12px 24px; border-right: 1px solid var(--mkb-border, #e3e0ea); }
    .mkbd-preview { flex: 1 1 54%; min-width: 0; display: flex; flex-direction: column; }
    .mkbd-preview-head { display: flex; align-items: baseline; gap: 10px; padding: 8px 12px 4px; font-size: 12px; font-weight: 600; }
    .mkbd-preview-board { flex: 1; min-height: 0; overflow: auto; }
    .mkbd-issues { margin: 0 12px 6px; padding: 6px 12px 6px 26px; font-size: 12px; color: var(--mkb-danger, #b3261e); border: 1px dashed var(--mkb-danger, #b3261e); border-radius: 8px; }
    .mkbd-hint { font-size: 11.5px; color: var(--mkb-muted, #6f6a7c); }
    .mkbd-json { width: 100%; font-family: ui-monospace, monospace; font-size: 12px; border: 1px solid var(--mkb-border, #e3e0ea); border-radius: 8px; padding: 8px; box-sizing: border-box; }
    @media (max-width: 900px) { .mkbd-body { flex-direction: column; } .mkbd-editors { border-right: none; border-bottom: 1px solid var(--mkb-border, #e3e0ea); } }
  `,
})
export class MosKanbanDesigner implements OnDestroy {
  protected readonly store = inject(DesignerStore);

  /** Config inicial (senão: rascunho salvo → default). */
  readonly config = input<BoardConfig | null>(null);
  /** Tema inicial (tokens alterados). */
  readonly theme = input<KanbanDesignTheme | null>(null);
  /** Registry do host — deixa o preview resolver rule:, icon: e format:. */
  readonly registry = input<KanbanRegistry | undefined>(undefined);
  /** Chave do rascunho automático em localStorage; '' desliga. */
  readonly storageKey = input<string>('mkb-designer-draft');

  /** Config a cada mudança VÁLIDA (para persistência pelo host). */
  readonly configChange = output<BoardConfig>();
  readonly themeChange = output<KanbanDesignTheme>();

  protected readonly importErrors = signal<ValidationIssue[]>([]);

  private initialized = false;

  constructor() {
    // Inicialização: input config > rascunho salvo > default do store.
    effect(() => {
      const config = this.config();
      const key = untracked(this.storageKey);
      if (!this.initialized) {
        this.initialized = true;
        if (config) {
          this.store.load(config, untracked(this.theme) ?? undefined);
        } else if (key) {
          this.store.loadDraft(key);
        }
        return;
      }
      if (config) this.store.load(config, untracked(this.theme) ?? undefined);
    });

    // Registry é referência viva (funções) — passa direto ao preview.
    effect(() => {
      this.store.registry = this.registry();
    });

    // Cada mudança válida: emite pro host + salva rascunho.
    effect(() => {
      const config = this.store.config();
      const theme = this.store.theme();
      if (!untracked(this.store.validation).valid) return;
      this.configChange.emit(config);
      this.themeChange.emit(theme);
      const key = untracked(this.storageKey);
      if (key) this.store.saveDraft(key);
    });
  }

  protected hasTheme(): boolean {
    return Object.keys(this.store.theme()).length > 0;
  }

  // ---- import / export -----------------------------------------------------------

  protected onImportFile(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    inputEl.value = '';
    if (!file) return;
    file.text().then((text) => {
      const result = this.store.import(text);
      this.importErrors.set(result.ok ? [] : result.errors);
    });
  }

  protected applyJson(area: HTMLTextAreaElement): void {
    const result = this.store.import(area.value);
    this.importErrors.set(result.ok ? [] : result.errors);
    // O textarea é editado pelo usuário, e o [value] só reescreve quando a
    // string ligada muda — sem isto ele fica com o texto digitado (design file
    // ou açúcar de eixo) em vez da config canônica que passou a valer.
    if (result.ok) area.value = this.store.exportConfigJson();
  }

  protected exportConfig(): void {
    this.download('board-config.json', this.store.exportConfigJson(), 'application/json');
  }

  protected exportDesign(): void {
    this.download('board-design.json', this.store.exportDesignJson(), 'application/json');
  }

  protected exportCss(): void {
    const css = this.store.exportThemeCss();
    if (css) this.download('kanban-theme.css', css, 'text/css');
  }

  protected clearDraft(): void {
    const key = this.storageKey();
    if (key) this.store.clearDraft(key);
  }

  private download(name: string, content: string, mime: string): void {
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  ngOnDestroy(): void {
    this.store.destroy();
  }
}
