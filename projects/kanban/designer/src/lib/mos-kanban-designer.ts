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
import { MatMenuModule } from '@angular/material/menu';
import { MatTabsModule } from '@angular/material/tabs';

import { BoardConfig, KanbanRegistry, ValidationIssue } from '@mosaicoo/kanban/core';
import { MosKanbanBoard } from '@mosaicoo/kanban/ui';

import { MkbCardEditor } from './card-editor';
import { MkbDataEditor } from './data-editor';
import { DesignerStore, KanbanDesignTheme } from './designer-store';
import { MkbIcon } from './icon';
import { MkbPipelineEditor } from './pipeline-editor';
import { MkbThemeEditor } from './theme-editor';

/**
 * Designer do Board — tela OPT-IN (entry point isolado
 * `@mosaicoo/kanban/designer`): edita visualmente o BoardConfig (pipeline,
 * cartão, dados, tema) com preview ao vivo e importa/exporta no formato que
 * o kanban consome em runtime.
 *
 * Visual: linguagem do Mosaicoo Design System (tela 13a dos Layouts). Os
 * tokens caem no DS do host quando embarcado — ver designer.css.
 */
@Component({
  selector: 'mos-kanban-designer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [DesignerStore],
  imports: [
    MatTabsModule,
    MatMenuModule,
    MkbIcon,
    MosKanbanBoard,
    MkbPipelineEditor,
    MkbCardEditor,
    MkbDataEditor,
    MkbThemeEditor,
  ],
  styleUrl: './designer.css',
  template: `
    <div class="mkbd-toolbar">
      <h2 class="mkbd-title">Designer do Board</h2>
      @if (store.errors().length; as count) {
        <span class="mkbd-chip mkbd-chip-error" role="status">
          <mkb-icon name="alert-circle" />
          {{ count }} erro(s)
        </span>
      } @else {
        <span class="mkbd-chip mkbd-chip-ok" role="status">
          <mkb-icon name="check-circle" />
          Config válida
        </span>
      }

      <div class="mkbd-toolbar-actions">
        <button class="mkbd-btn mkbd-btn-outline" type="button" (click)="fileInput.click()">
          <mkb-icon name="upload" />
          Importar
        </button>
        <input
          #fileInput
          type="file"
          accept=".json,application/json"
          hidden
          (change)="onImportFile($event)"
        />

        <button class="mkbd-btn mkbd-btn-tonal" type="button" [matMenuTriggerFor]="exportMenu">
          <mkb-icon name="download" />
          Exportar
          <mkb-icon name="expand" />
        </button>
        <mat-menu #exportMenu="matMenu">
          <button mat-menu-item type="button" (click)="exportConfig()">
            <span class="mkbd-menu-item">
              <strong>Exportar config</strong>
              <small>BoardConfig — o que o runtime consome</small>
            </span>
          </button>
          <button mat-menu-item type="button" (click)="exportDesign()">
            <span class="mkbd-menu-item">
              <strong>Exportar design</strong>
              <small>Config + tema, para reabrir aqui</small>
            </span>
          </button>
          <button mat-menu-item type="button" [disabled]="!hasTheme()" (click)="exportCss()">
            <span class="mkbd-menu-item">
              <strong>Exportar CSS</strong>
              <small>Só os tokens alterados</small>
            </span>
          </button>
        </mat-menu>

        @if (storageKey()) {
          <span class="mkbd-toolbar-sep"></span>
          <button class="mkbd-btn mkbd-btn-danger" type="button" (click)="clearDraft()">
            <mkb-icon name="trash" />
            Limpar rascunho
          </button>
        }
      </div>
    </div>

    @if (importErrors().length) {
      <div class="mkbd-banner" role="alert">
        <mkb-icon name="alert-circle" />
        <div>
          <strong>Importação rejeitada</strong>
          <ul>
            @for (issue of importErrors(); track $index) {
              <li><code>{{ issue.path }}</code> {{ issue.message }}</li>
            }
          </ul>
        </div>
        <button class="mkbd-icon-btn" type="button" (click)="importErrors.set([])" aria-label="Fechar aviso">
          <mkb-icon name="close" />
        </button>
      </div>
    }

    <div class="mkbd-body">
      <div class="mkbd-editors">
        <mat-tab-group class="mkbd-tabs" stretchTabs="false" animationDuration="0ms">
          <mat-tab label="Pipeline">
            <div class="mkbd-pane"><mkb-pipeline-editor /></div>
          </mat-tab>
          <mat-tab label="Cartão">
            <div class="mkbd-pane"><mkb-card-editor /></div>
          </mat-tab>
          <mat-tab label="Dados">
            <div class="mkbd-pane"><mkb-data-editor /></div>
          </mat-tab>
          <mat-tab label="Tema">
            <div class="mkbd-pane"><mkb-theme-editor /></div>
          </mat-tab>
          <mat-tab label="JSON">
            <div class="mkbd-pane">
              <p class="mkbd-hint">
                BoardConfig ao vivo. Edite e aplique — inválido não substitui o design atual.
              </p>
              <textarea class="mkbd-json" rows="22" spellcheck="false" [value]="store.exportConfigJson()" #jsonArea></textarea>
              <button class="mkbd-btn mkbd-btn-outline" type="button" (click)="applyJson(jsonArea)">
                Aplicar JSON
              </button>
            </div>
          </mat-tab>
        </mat-tab-group>
      </div>

      <div class="mkbd-preview">
        <div class="mkbd-preview-head">
          <mkb-icon name="eye" class="mkbd-preview-eye" />
          <span class="mkbd-overline">Preview ao vivo</span>
          @if (store.errors().length) {
            <span class="mkbd-hint mkbd-preview-note">mostrando a última config válida</span>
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
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
      background: var(--mkbd-surface);
    }

    /* ---- sub-header ---- */
    .mkbd-toolbar {
      flex: none;
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      padding: 14px 20px 12px;
      background: var(--mkbd-panel);
      border-bottom: 1px solid var(--mkbd-border-soft);
    }
    .mkbd-title {
      margin: 0;
      font: 500 17px var(--mkbd-font);
      letter-spacing: -0.2px;
    }
    .mkbd-toolbar-actions {
      margin-left: auto;
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .mkbd-toolbar-sep {
      width: 1px;
      height: 26px;
      background: var(--mkbd-border);
    }
    .mkbd-menu-item {
      display: flex;
      flex-direction: column;
      line-height: 1.35;
    }
    .mkbd-menu-item strong { font: 500 13px var(--mkbd-font); }
    .mkbd-menu-item small { font-size: 11px; color: var(--mkbd-muted); }

    /* ---- banner de erro de importação ---- */
    .mkbd-banner {
      flex: none;
      display: flex;
      align-items: flex-start;
      gap: 10px;
      margin: 12px 20px 0;
      padding: 12px 14px;
      border: 1px solid var(--mkbd-error);
      border-radius: var(--mkbd-radius-lg);
      background: var(--mkbd-error-container);
      color: var(--mkbd-error);
      font-size: 12px;
    }
    .mkbd-banner > mkb-icon { font-size: 20px; margin-top: 1px; }
    .mkbd-banner ul { margin: 4px 0 0; padding-left: 18px; }
    .mkbd-banner strong { font: 500 13px var(--mkbd-font); }
    .mkbd-banner > .mkbd-icon-btn { margin-left: auto; color: inherit; }

    /* ---- corpo ---- */
    .mkbd-body { display: flex; flex: 1; min-height: 0; }
    .mkbd-editors {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-width: 0;
      background: var(--mkbd-canvas);
      border-right: 1px solid var(--mkbd-border);
    }
    .mkbd-pane { padding: 18px 20px 28px; }

    /* ---- tabs no padrão M3 do DS ---- */
    /* O tema M3 do host define a paleta do Material; aqui as tabs são
     * alinhadas ao DS por SELETOR (os tokens --mat-tab-* variam por versão,
     * o nome de classe MDC é o contrato estável). */
    .mkbd-tabs { flex: 1; min-height: 0; }
    .mkbd-tabs ::ng-deep .mat-mdc-tab-header {
      background: var(--mkbd-panel);
      padding: 0 12px;
      flex: none;
      border-bottom: 1px solid var(--mkbd-border-soft);
    }
    .mkbd-tabs ::ng-deep .mat-mdc-tab { min-width: 0; padding: 0 14px; }
    .mkbd-tabs ::ng-deep .mdc-tab__text-label {
      font: 500 13.5px var(--mkbd-font);
      letter-spacing: 0;
      color: var(--mkbd-muted);
      transition: color var(--mkbd-dur) var(--mkbd-ease);
    }
    .mkbd-tabs ::ng-deep .mdc-tab--active .mdc-tab__text-label { color: var(--mkbd-primary); }
    .mkbd-tabs ::ng-deep .mdc-tab-indicator__content--underline {
      border-top-width: 3px;
      border-radius: 3px 3px 0 0;
      border-color: var(--mkbd-primary);
    }
    .mkbd-tabs ::ng-deep .mat-mdc-tab-body-wrapper { flex: 1; min-height: 0; }
    .mkbd-tabs ::ng-deep .mat-mdc-tab-body-content { overflow: auto; }

    /* ---- preview ---- */
    .mkbd-preview {
      flex: none;
      width: clamp(360px, 42%, 560px);
      display: flex;
      flex-direction: column;
      min-width: 0;
      background: var(--mkbd-surface);
    }
    .mkbd-preview-head {
      flex: none;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 14px 18px 10px;
    }
    .mkbd-preview-eye { font-size: 16px; color: var(--mkbd-success); }
    .mkbd-preview-note { margin: 0; text-transform: none; }
    .mkbd-preview-board { flex: 1; min-height: 0; overflow: auto; padding: 0 18px 16px; }
    /* o board se dimensiona pelo conteúdo; no preview ele ocupa o painel */
    .mkbd-preview-board > mos-kanban-board { display: block; height: 100%; }
    .mkbd-issues {
      margin: 0 18px 8px;
      padding: 8px 12px 8px 26px;
      font-size: 11.5px;
      color: var(--mkbd-error);
      background: var(--mkbd-error-container);
      border-radius: var(--mkbd-radius-md);
    }
    .mkbd-issues code, .mkbd-banner code { font-family: var(--mkbd-font-mono); }

    /* ---- aba JSON ---- */
    .mkbd-json {
      display: block;
      width: 100%;
      margin-bottom: 12px;
      padding: 12px;
      border: 1px solid var(--mkbd-border-strong);
      border-radius: var(--mkbd-radius-md);
      background: var(--mkbd-panel);
      color: var(--mkbd-fg);
      font: 400 12px/1.5 var(--mkbd-font-mono);
      box-sizing: border-box;
      resize: vertical;
    }
    .mkbd-json:focus-visible { outline: none; border-color: var(--mkbd-primary); box-shadow: var(--mkbd-focus-ring); }

    /* ---- painel de menu (§11 do DS) ----
     * O overlay do CDK é irmão do app no <body>, fora deste componente: a
     * regra precisa ser global (::ng-deep sem :host) e o tema escuro vem do
     * seletor raiz do DS, não do :host-context daqui. Fica no shell porque
     * ele está sempre presente enquanto a tela existe. */
    ::ng-deep .mat-mdc-menu-panel.mkbd-menu {
      min-width: 176px;
      padding: 6px;
      border: 1px solid var(--color-border, #e6e8ee);
      border-radius: var(--radius-xl, 14px);
      background: var(--color-panel, #ffffff);
      box-shadow: var(--elevation-2, 0 1px 2px rgba(20, 22, 30, 0.1), 0 2px 6px rgba(20, 22, 30, 0.08));
    }
    /* Altura do painel: ~7,5 itens de 38px. O meio item cortado é o sinal
     * de que há mais conteúdo (convenção do Material, que corta em 5,5 itens
     * de 48px). Sem isso, uma lista de 18 tipos cobria a tela inteira. */
    ::ng-deep .mkbd-menu .mat-mdc-menu-content {
      padding: 0;
      max-height: 285px;
      overflow-y: auto;
      overscroll-behavior: contain;
    }
    /* busca fixa no topo enquanto a lista rola */
    ::ng-deep .mkbd-menu .mkbd-menu-search {
      position: sticky;
      top: 0;
      z-index: 1;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 2px 4px 8px;
      background: var(--color-panel, #ffffff);
    }
    ::ng-deep .mkbd-menu .mkbd-menu-search input {
      flex: 1;
      min-width: 0;
      height: 34px;
      padding: 0 10px;
      border: 1px solid var(--color-border-strong, #c9cdd6);
      border-radius: var(--radius-sm, 8px);
      background: var(--color-panel, #ffffff);
      color: var(--color-foreground, #1e1f24);
      font: 400 12.5px var(--font-sans, 'Roboto', system-ui, sans-serif);
      outline: none;
    }
    ::ng-deep .mkbd-menu .mkbd-menu-search input:focus {
      border-color: var(--color-primary, #5e35b1);
      box-shadow: var(--focus-ring, 0 0 0 3px rgba(94, 53, 177, 0.4));
    }
    ::ng-deep .mkbd-menu .mkbd-menu-count {
      font: 500 10px var(--font-mono, ui-monospace, monospace);
      color: var(--color-muted, #8b909c);
      padding-right: 4px;
    }
    ::ng-deep .mkbd-menu .mkbd-menu-empty {
      margin: 0;
      padding: 10px;
      font-size: 12px;
      color: var(--color-muted, #8b909c);
    }
    ::ng-deep .mkbd-menu .mat-mdc-menu-item {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 38px;
      padding: 0 10px;
      border-radius: var(--radius-md, 10px);
      color: var(--color-secondary, #4a4d57);
      font: 400 12.5px var(--font-sans, 'Roboto', system-ui, sans-serif);
      letter-spacing: 0;
    }
    ::ng-deep .mkbd-menu .mat-mdc-menu-item .mat-mdc-menu-item-text {
      font: inherit;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    ::ng-deep .mkbd-menu .mat-mdc-menu-item:hover:not([disabled]) {
      background: color-mix(in srgb, var(--color-foreground, #1e1f24) 8%, transparent);
    }
    ::ng-deep .mkbd-menu .mkbd-menu-item-active {
      background: var(--color-primary-container, #ede7f6);
      color: var(--color-on-primary-container, #2a1258);
      font-weight: 500;
    }
    ::ng-deep .mkbd-menu .mat-mdc-menu-item[disabled] { color: var(--color-disabled-fg, #b3b7c1); }
    /* itens ricos do menu Exportar */
    ::ng-deep .mkbd-menu .mkbd-menu-item { display: flex; flex-direction: column; line-height: 1.35; }
    ::ng-deep .mkbd-menu .mkbd-menu-item strong { font: 500 13px var(--font-sans, sans-serif); }
    ::ng-deep .mkbd-menu .mkbd-menu-item small { font-size: 11px; color: var(--color-muted, #8b909c); }
    /* indicador de seleção múltipla */
    ::ng-deep .mkbd-menu .mkbd-menu-check {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 16px;
      height: 16px;
      flex: none;
      border: 1.5px solid var(--color-border-strong, #c9cdd6);
      border-radius: 4px;
    }
    ::ng-deep .mkbd-menu .mkbd-menu-check-on {
      background: var(--color-primary, #5e35b1);
      border-color: var(--color-primary, #5e35b1);
    }
    ::ng-deep .mkbd-menu .mkbd-menu-check-on::after {
      content: '';
      width: 4px;
      height: 8px;
      margin-top: -2px;
      border: solid var(--color-on-primary, #ffffff);
      border-width: 0 1.8px 1.8px 0;
      transform: rotate(45deg);
    }

    @media (max-width: 900px) {
      .mkbd-body { flex-direction: column; }
      .mkbd-editors { border-right: none; border-bottom: 1px solid var(--mkbd-border); }
      .mkbd-preview { width: auto; flex: 1; }
    }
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
