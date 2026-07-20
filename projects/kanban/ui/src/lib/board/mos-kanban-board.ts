import { ChangeDetectionStrategy, Component } from '@angular/core';

import { MKB_VERSION } from '@mosaicoo/kanban/core';

/**
 * <mos-kanban-board> — componente raiz da camada visual.
 *
 * F0: casca com estado vazio (o board real chega na F2, sobre a API do core).
 * Todo o visual usa tokens `--mkb-*` com fallback em cadeia para os tokens do
 * DS Mosaicoo e, por fim, para um default embutido — dentro da plataforma o
 * tema é herdado (claro/escuro), fora dela o componente é auto-suficiente.
 */
@Component({
  selector: 'mos-kanban-board',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mkb-board" role="region" aria-label="Kanban board">
      <div class="mkb-empty">
        <span class="mkb-empty-title">Nenhum board configurado</span>
        <span class="mkb-empty-hint">mos-kanban-board · v{{ version }}</span>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }
    .mkb-board {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 240px;
      height: 100%;
      background: var(--mkb-surface, var(--color-background, #f6f5f8));
      border: 1px solid var(--mkb-border, var(--color-border, #e3e0ea));
      border-radius: var(--mkb-radius, var(--radius-md, 10px));
      font-family: var(--mkb-font, var(--font-sans, system-ui, sans-serif));
    }
    .mkb-empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      color: var(--mkb-muted, var(--color-muted, #6f6a7c));
    }
    .mkb-empty-title {
      font-size: 14px;
      font-weight: 500;
    }
    .mkb-empty-hint {
      font-size: 11px;
      opacity: 0.75;
    }
  `,
})
export class MosKanbanBoard {
  protected readonly version = MKB_VERSION;
}
