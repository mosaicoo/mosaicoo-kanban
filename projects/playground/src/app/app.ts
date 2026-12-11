import { Component, computed, effect, signal, ChangeDetectionStrategy } from '@angular/core';

import { LocalStorageKanbanAdapter, loadBoard } from '@mosaicoo/kanban/adapters';
import { BoardConfig, KanbanBoard, KanbanRegistry, MKB_VERSION } from '@mosaicoo/kanban/core';
import {
  KanbanDropRejection,
  KanbanEntryActionEvent,
  KanbanItemAction,
  KanbanItemActionEvent,
  MosKanbanBoard,
} from '@mosaicoo/kanban/ui';
import { MosKanbanDesigner } from '@mosaicoo/kanban/designer';

import kanbanClassico from './templates/kanban-classico.json';
import lineupPortuario from './templates/lineup-portuario.json';
import pipelineImobiliario from './templates/pipeline-imobiliario.json';

/**
 * Ícones do cartão declarativo: o HOST registra-os no registry (`icon:<nome>`);
 * a config só carrega os NOMES (serializável). Aqui usamos emoji para não
 * acoplar o playground a nenhuma biblioteca de ícones — num app real seriam
 * os SVGs do design system.
 */
const ICONS: Record<string, string> = {
  bed: '🛏️',
  car: '🚗',
  ruler: '📐',
  flame: '🔥',
  clock: '⏱️',
  snow: '❄️',
  calendar: '📅',
  doc: '📄',
  check: '✓',
};

/**
 * Cada template (config JSON pura) vira um board
 * carregado por ADAPTER (loadBoard) com persistência em localStorage —
 * recarregue a página e o estado fica; abra em duas abas e o evento
 * 'storage' vira tempo real entre elas. O cast via unknown é do import
 * estático do TS; o gate real é o validateConfig/createBoard (runtime).
 */
/** Config de STRESS: gerada por código — continua sendo só DADOS.
 * ~600 cards distribuídos em 6 colunas para medir perf de arrasto/render. */
function stressConfig(perColumn = 100): BoardConfig {
  const columns = ['backlog', 'todo', 'doing', 'review', 'done', 'archived'];
  const items = [];
  for (const col of columns) {
    for (let i = 0; i < perColumn; i++) {
      items.push({
        id: `${col}-${i}`,
        column: col,
        titulo: `Card ${col} #${i}`,
        prioridade: i % 3 === 0 ? 'alta' : 'normal',
      });
    }
  }
  return {
    columns: columns.map((id) => ({ id, title: id })),
    card: {
      blocks: [
        { type: 'text', field: 'titulo', variant: 'title' },
        { type: 'tag', field: 'prioridade' },
      ],
    },
    items,
  };
}

const TEMPLATES: Record<string, { label: string; config: BoardConfig }> = {
  classico: {
    label: 'Kanban clássico',
    config: kanbanClassico as unknown as BoardConfig,
  },
  portuario: {
    label: 'Lineup portuário (swimlanes)',
    config: lineupPortuario as unknown as BoardConfig,
  },
  imobiliario: {
    label: 'Pipeline imobiliário',
    config: pipelineImobiliario as unknown as BoardConfig,
  },
  stress: {
    label: 'Stress (600 cards)',
    config: stressConfig(),
  },
};

@Component({
  selector: 'app-root',
  imports: [MosKanbanBoard, MosKanbanDesigner],
  templateUrl: './app.html',
  // Detecção de mudanças eager mantida pela migração para o Angular 22.
  // eslint-disable-next-line @angular-eslint/prefer-on-push-component-change-detection
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './app.scss',
})
export class App {
  protected readonly version = MKB_VERSION;

  /** Modo Designer (entry point opt-in @mosaicoo/kanban/designer). */
  protected readonly designerMode = signal(false);

  /** Tema do HOST: um seletor raiz único no <html>, como manda o DS. */
  protected readonly dark = signal(false);
  protected toggleTheme(): void {
    this.dark.update((d) => !d);
    document.documentElement.dataset['theme'] = this.dark() ? 'dark' : 'light';
  }
  /** Semente do designer: a config do template selecionado. */
  protected designerSeed(): BoardConfig {
    return TEMPLATES[this.templateKey()]!.config;
  }
  protected readonly templates = Object.entries(TEMPLATES).map(([key, t]) => ({
    key,
    label: t.label,
  }));

  /** Registry compartilhado com os ícones do cartão declarativo. */
  protected readonly registry = ((): KanbanRegistry => {
    const r = new KanbanRegistry();
    for (const [name, glyph] of Object.entries(ICONS)) r.register(`icon:${name}`, glyph);
    return r;
  })();

  protected readonly templateKey = signal('classico');
  protected readonly board = signal<KanbanBoard | null>(null);
  protected readonly loading = signal(false);
  private adapter: LocalStorageKanbanAdapter | null = null;

  protected readonly itemActions: KanbanItemAction[] = [
    { id: 'detalhes', label: 'Ver detalhes' },
    { id: 'remover', label: 'Remover item' },
  ];

  /** Ponte de reatividade do playground (a lib tem a sua própria). */
  private readonly revision = signal(0);
  protected readonly canUndo = computed(() => (this.revision(), this.board()?.canUndo ?? false));
  protected readonly canRedo = computed(() => (this.revision(), this.board()?.canRedo ?? false));
  protected readonly readOnly = computed(
    () => (this.revision(), this.board()?.state.readOnly ?? false),
  );

  protected readonly toast = signal<string | null>(null);
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect((onCleanup) => {
      const board = this.board();
      if (!board) return;
      const off = board.subscribe(() => this.revision.update((r) => r + 1));
      onCleanup(() => {
        off();
        board.destroy();
      });
    });
    void this.loadTemplate(this.templateKey());
  }

  protected selectTemplate(key: string): void {
    this.templateKey.set(key);
    void this.loadTemplate(key);
  }

  /** Zera o estado salvo do template atual e recarrega a semente. */
  protected resetTemplate(): void {
    this.adapter?.clear();
    void this.loadTemplate(this.templateKey());
  }

  private async loadTemplate(key: string): Promise<void> {
    this.loading.set(true);
    this.board.set(null);
    const adapter = new LocalStorageKanbanAdapter(`mkb-playground:${key}`, TEMPLATES[key]!.config);
    const board = await loadBoard(adapter, {
      registry: this.registry,
      host: { locale: 'pt-BR' },
      onPersistError: (_error, change) =>
        this.showToast(`Falha ao persistir (${change.type}) — mudança desfeita`),
    });
    // troca rápida de template: só publica se ainda é o selecionado
    if (this.templateKey() === key) {
      this.adapter = adapter;
      this.board.set(board);
      this.loading.set(false);
    } else {
      board.destroy();
    }
  }

  protected toggleReadOnly(): void {
    const board = this.board();
    if (!board) return;
    board.execute({ type: 'setReadOnly', readOnly: !board.state.readOnly });
  }

  protected onRejected(rejection: KanbanDropRejection): void {
    const cell = rejection.laneId
      ? `${rejection.columnId} × ${rejection.laneId}`
      : rejection.columnId;
    this.showToast(`Movimento recusado (${rejection.itemId} → ${cell}): ${rejection.reason}`);
  }

  protected onItemAction(event: KanbanItemActionEvent): void {
    if (event.actionId === 'remover') {
      const result = this.board()?.execute({
        type: 'removeItem',
        itemId: event.item.id,
      });
      this.showToast(
        result?.ok
          ? `${event.item.id} removido (desfazível)`
          : `Remoção recusada: ${(result as { reason?: string })?.reason}`,
      );
      return;
    }
    const title = event.item['titulo'] ?? event.item['title'] ?? event.item.id;
    this.showToast(`Ação "${event.actionId}" em ${event.item.id} — ${title}`);
  }

  private showToast(message: string): void {
    this.toast.set(message);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), 3500);
  }

  /** Ações de ENTRY (bloco items declarativo). */
  protected onEntryAction(event: KanbanEntryActionEvent): void {
    this.showToast(
      `Entry "${event.entry['label'] ?? event.entry.id}" do card ${event.card.id}: ação ${event.actionId}`,
    );
  }
}
