import { Component, computed, signal } from '@angular/core';

import { createBoard, MKB_VERSION } from '@mosaicoo/kanban/core';
import {
  KanbanDropRejection,
  MosKanbanBoard,
  MosKanbanCardDef,
} from '@mosaicoo/kanban/ui';

/** Demo F2: Kanban clássico — colunas estáticas, WIP limit, coluna travada,
 * filtro de texto, undo/redo e cartão custom. Tudo local (adapters na F4). */
@Component({
  selector: 'app-root',
  imports: [MosKanbanBoard, MosKanbanCardDef],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly version = MKB_VERSION;

  protected readonly board = createBoard({
    columns: [
      { id: 'backlog', title: 'Backlog' },
      { id: 'todo', title: 'A Fazer' },
      { id: 'doing', title: 'Fazendo', limit: 3 },
      { id: 'done', title: 'Feito' },
      { id: 'archived', title: 'Arquivado', locked: true },
    ],
    items: [
      { id: 'MKB-1', column: 'backlog', title: 'Swimlanes e agrupamento dinâmico', tag: 'F3' },
      { id: 'MKB-2', column: 'backlog', title: 'Filtros e pesquisa na UI', tag: 'F3' },
      { id: 'MKB-3', column: 'todo', title: 'Adapter REST de referência', tag: 'F4' },
      { id: 'MKB-4', column: 'todo', title: 'Tempo real via connect()', tag: 'F4' },
      { id: 'MKB-5', column: 'doing', title: 'Drag and drop com CDK', tag: 'F2' },
      { id: 'MKB-6', column: 'doing', title: 'Estados vazio/carregando/erro', tag: 'F2' },
      { id: 'MKB-7', column: 'done', title: 'Core headless (zero deps)', tag: 'F1' },
      { id: 'MKB-8', column: 'done', title: 'Guard-rail de API pública', tag: 'F0' },
      { id: 'MKB-9', column: 'archived', title: 'Scaffold do workspace', tag: 'F0' },
    ],
  });

  /** Ponte de reatividade do playground (a lib tem a sua própria). */
  private readonly revision = signal(0);
  protected readonly canUndo = computed(() => (this.revision(), this.board.canUndo));
  protected readonly canRedo = computed(() => (this.revision(), this.board.canRedo));
  protected readonly readOnly = computed(
    () => (this.revision(), this.board.state.readOnly),
  );

  protected readonly rejection = signal<string | null>(null);
  private rejectionTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.board.subscribe(() => this.revision.update((r) => r + 1));
  }

  protected onFilter(text: string): void {
    this.board.execute({
      type: 'setFilters',
      filters: text.trim() ? [{ text: text.trim() }] : [],
    });
  }

  protected toggleReadOnly(): void {
    this.board.execute({ type: 'setReadOnly', readOnly: !this.board.state.readOnly });
  }

  protected onRejected(rejection: KanbanDropRejection): void {
    this.rejection.set(
      `Movimento recusado (${rejection.itemId} → ${rejection.columnId}): ${rejection.reason}`,
    );
    clearTimeout(this.rejectionTimer);
    this.rejectionTimer = setTimeout(() => this.rejection.set(null), 3500);
  }
}
