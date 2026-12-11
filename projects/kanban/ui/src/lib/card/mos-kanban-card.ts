import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { KanbanItem } from '@mosaicoo/kanban/core';

/** Cartão DEFAULT (usado quando o consumidor não projeta um template
 * mosKanbanCard): título do item, ou o id quando não há título. Visual 100% por tokens. */
@Component({
  selector: 'mos-kanban-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="mkb-card-title">{{ title() }}</span>
  `,
  styles: `
    :host {
      display: block;
    }
    .mkb-card-title {
      font-size: 13px;
      font-weight: 500;
      color: var(--mkb-foreground, var(--color-foreground, #241f33));
      overflow-wrap: anywhere;
    }
  `,
})
export class MosKanbanCard {
  readonly item = input.required<KanbanItem>();

  protected title(): string {
    const title = this.item()['title'];
    return typeof title === 'string' && title !== '' ? title : this.item().id;
  }
}
