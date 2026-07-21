import { computed, Injectable, signal } from '@angular/core';

import {
  BoardConfig,
  createBoard,
  KanbanAxisConfig,
  KanbanBoard,
  KanbanGroupDef,
  KanbanRegistry,
  validateConfig,
  ValidationIssue,
} from '@mosaicoo/kanban/core';

import { TOKEN_GROUPS } from './design-meta';

/** Tema do designer: só os tokens ALTERADOS em relação ao default. */
export type KanbanDesignTheme = Record<string, string>;

/** Arquivo de design completo (round-trip do designer). O `config` sozinho
 * também é aceito na importação — é o BoardConfig puro do runtime. */
export interface KanbanDesignFile {
  version: 1;
  config: BoardConfig;
  theme?: KanbanDesignTheme;
}

/** Eixo em forma canônica de edição (sempre objeto). */
export interface DraftAxis extends KanbanAxisConfig {
  groups?: KanbanGroupDef[];
}

const DEFAULT_CONFIG: BoardConfig = {
  columns: {
    groups: [
      { id: 'todo', title: 'A Fazer' },
      { id: 'doing', title: 'Fazendo' },
      { id: 'done', title: 'Feito' },
    ],
  },
  card: { blocks: [{ type: 'text', field: 'title', variant: 'title' }] },
  items: [
    { id: 'item-1', column: 'todo', title: 'Primeiro cartão' },
    { id: 'item-2', column: 'doing', title: 'Segundo cartão' },
  ],
};

/**
 * Estado do Designer — instância POR componente (provider do
 * MosKanbanDesigner; nunca singleton de módulo). Fonte da verdade é um
 * BoardConfig serializável em forma canônica de edição (eixos como objeto);
 * toda mutação passa por `update()` (clone → muta → valida → re-preview).
 */
@Injectable()
export class DesignerStore {
  readonly config = signal<BoardConfig>(structuredClone(DEFAULT_CONFIG));
  readonly theme = signal<KanbanDesignTheme>({});
  registry: KanbanRegistry | undefined;

  /** Validação contínua da config em edição. */
  readonly validation = computed(() => validateConfig(this.config()));
  readonly errors = computed<ValidationIssue[]>(() => this.validation().errors);

  /** Board do preview — recriado a cada config VÁLIDA (a inválida mantém o
   * último preview bom, com os erros listados ao lado). */
  private lastGood: KanbanBoard | null = null;
  readonly previewBoard = computed<KanbanBoard | null>(() => {
    const cfg = this.config();
    if (!validateConfig(cfg).valid) return this.lastGood;
    try {
      this.lastGood?.destroy();
      this.lastGood = createBoard(structuredClone(cfg), { registry: this.registry });
    } catch {
      /* estrutural já validado; regra de runtime inesperada mantém o último */
    }
    return this.lastGood;
  });

  /** String de estilo com os tokens alterados (aplicada no preview). */
  readonly themeStyle = computed(() =>
    Object.entries(this.theme())
      .map(([token, value]) => `${token}: ${value}`)
      .join('; '),
  );

  // ---- mutações ---------------------------------------------------------------

  /** Toda mutação: clona, aplica, publica (imutável p/ OnPush). */
  update(mutator: (draft: BoardConfig) => void): void {
    const draft = structuredClone(this.config());
    mutator(draft);
    this.config.set(draft);
  }

  load(config: BoardConfig, theme?: KanbanDesignTheme): void {
    this.config.set(this.canonicalize(structuredClone(config)));
    if (theme) this.theme.set({ ...theme });
  }

  setToken(token: string, value: string): void {
    const def = TOKEN_GROUPS.flatMap((g) => g.tokens).find((t) => t.token === token);
    const next = { ...this.theme() };
    if (!value || value === def?.default) delete next[token];
    else next[token] = value;
    this.theme.set(next);
  }

  resetTheme(): void {
    this.theme.set({});
  }

  // ---- eixos em forma canônica --------------------------------------------------

  /** Eixo de colunas SEMPRE como objeto (açúcar de array normalizado). */
  columnsAxis(): DraftAxis {
    return this.axisOf(this.config().columns);
  }

  lanesAxis(): DraftAxis | null {
    const lanes = this.config().lanes;
    return lanes ? this.axisOf(lanes) : null;
  }

  private axisOf(axis: BoardConfig['columns']): DraftAxis {
    if (Array.isArray(axis)) {
      return {
        groups: axis.map((g) => (typeof g === 'string' ? { id: g } : { ...g })),
      };
    }
    return {
      ...axis,
      groups: axis.groups?.map((g) => (typeof g === 'string' ? { id: g } : { ...g })),
    };
  }

  /** Importa qualquer config para a forma canônica de edição. */
  private canonicalize(config: BoardConfig): BoardConfig {
    config.columns = this.axisOf(config.columns);
    if (config.lanes) config.lanes = this.axisOf(config.lanes);
    return config;
  }

  // ---- import / export ----------------------------------------------------------

  /** Aceita BoardConfig puro OU KanbanDesignFile; retorna erros sem aplicar
   * quando a config é inválida. */
  import(json: string): { ok: boolean; errors: ValidationIssue[] } {
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch (e) {
      return { ok: false, errors: [{ path: '', message: `JSON inválido: ${(e as Error).message}` }] };
    }
    const asFile = parsed as Partial<KanbanDesignFile>;
    const isDesignFile = !!asFile.config;
    const config = (asFile.config ?? parsed) as BoardConfig;
    const result = validateConfig(config);
    if (!result.valid) return { ok: false, errors: result.errors };
    // Design file descreve o design INTEIRO: sem `theme` = tema no padrão, o
    // que ZERA os tokens em edição. BoardConfig puro só traz estrutura, então
    // preserva o tema atual.
    this.load(config, isDesignFile ? (asFile.theme ?? {}) : undefined);
    return { ok: true, errors: [] };
  }

  exportConfigJson(): string {
    return JSON.stringify(this.config(), null, 2);
  }

  exportDesignJson(): string {
    const file: KanbanDesignFile = { version: 1, config: this.config() };
    if (Object.keys(this.theme()).length) file.theme = this.theme();
    return JSON.stringify(file, null, 2);
  }

  /** Snippet CSS só com os tokens alterados (nada = string vazia). */
  exportThemeCss(): string {
    const entries = Object.entries(this.theme());
    if (!entries.length) return '';
    const lines = entries.map(([token, value]) => `  ${token}: ${value};`);
    return `/* Tema @mosaicoo/kanban — gerado pelo Designer */\n:root {\n${lines.join('\n')}\n}\n`;
  }

  // ---- rascunho local -------------------------------------------------------------

  saveDraft(storageKey: string): void {
    try {
      localStorage.setItem(storageKey, this.exportDesignJson());
    } catch {
      /* storage cheio/indisponível: rascunho é conveniência, não requisito */
    }
  }

  loadDraft(storageKey: string): boolean {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? this.import(raw).ok : false;
    } catch {
      return false;
    }
  }

  clearDraft(storageKey: string): void {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      /* idem */
    }
  }

  destroy(): void {
    this.lastGood?.destroy();
    this.lastGood = null;
  }
}
