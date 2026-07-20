import { Component, computed, effect, signal } from '@angular/core';

import { BoardConfig, createBoard, KanbanBoard, MKB_VERSION } from '@mosaicoo/kanban/core';
import {
  KanbanDropRejection,
  KanbanItemAction,
  KanbanItemActionEvent,
  MosKanbanBoard,
  MosKanbanCardDef,
} from '@mosaicoo/kanban/ui';

import kanbanClassico from './templates/kanban-classico.json';
import lineupPortuario from './templates/lineup-portuario.json';
import pipelineImobiliario from './templates/pipeline-imobiliario.json';

/**
 * Demo F3: os TRÊS domínios rodando só com config JSON (docs/01 §4) — o board
 * é criado direto do template, sem código de domínio. Persistência chega na F4.
 * O cast via unknown é do import estático do TS; o gate real de uma config
 * vinda de fora é o validateConfig/createBoard (runtime).
 */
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
};

@Component({
  selector: 'app-root',
  imports: [MosKanbanBoard, MosKanbanCardDef],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly version = MKB_VERSION;
  protected readonly templates = Object.entries(TEMPLATES).map(([key, t]) => ({
    key,
    label: t.label,
  }));

  protected readonly templateKey = signal('classico');
  protected readonly board = computed<KanbanBoard>(() =>
    createBoard(TEMPLATES[this.templateKey()]!.config),
  );

  protected readonly itemActions: KanbanItemAction[] = [
    { id: 'detalhes', label: 'Ver detalhes' },
    { id: 'remover', label: 'Remover item' },
  ];

  /** Ponte de reatividade do playground (a lib tem a sua própria). */
  private readonly revision = signal(0);
  protected readonly canUndo = computed(
    () => (this.revision(), this.board().canUndo),
  );
  protected readonly canRedo = computed(
    () => (this.revision(), this.board().canRedo),
  );
  protected readonly readOnly = computed(
    () => (this.revision(), this.board().state.readOnly),
  );

  protected readonly toast = signal<string | null>(null);
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect((onCleanup) => {
      const board = this.board();
      const off = board.subscribe(() => this.revision.update((r) => r + 1));
      onCleanup(() => {
        off();
        board.destroy();
      });
    });
  }

  protected selectTemplate(key: string): void {
    this.templateKey.set(key);
  }

  protected toggleReadOnly(): void {
    const board = this.board();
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
      const result = this.board().execute({
        type: 'removeItem',
        itemId: event.item.id,
      });
      this.showToast(
        result.ok
          ? `${event.item.id} removido (desfazível)`
          : `Remoção recusada: ${(result as { reason: string }).reason}`,
      );
      return;
    }
    this.showToast(`${event.item.id}: ${event.item['title']}`);
  }

  private showToast(message: string): void {
    this.toast.set(message);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), 3500);
  }
}
