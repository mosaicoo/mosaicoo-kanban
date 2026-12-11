import { Directive, inject, TemplateRef } from '@angular/core';

import { KanbanItem } from '@mosaicoo/kanban/core';

/** Contexto do template de cartão custom. */
export interface KanbanCardContext {
  $implicit: KanbanItem;
}

/**
 * Template de cartão custom, projetado no board:
 *
 *   <mos-kanban-board [board]="board">
 *     <ng-template mosKanbanCard let-item>{{ item['title'] }}</ng-template>
 *   </mos-kanban-board>
 *
 * Sem o template, o board renderiza o cartão default.
 */
@Directive({ selector: 'ng-template[mosKanbanCard]' })
export class MosKanbanCardDef {
  readonly template = inject(TemplateRef<KanbanCardContext>);

  static ngTemplateContextGuard(
    _dir: MosKanbanCardDef,
    _ctx: unknown,
  ): _ctx is KanbanCardContext {
    return true;
  }
}
