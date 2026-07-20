import { Component } from '@angular/core';

import { MKB_VERSION } from '@mosaicoo/kanban/core';
import { MosKanbanBoard } from '@mosaicoo/kanban/ui';

@Component({
  selector: 'app-root',
  imports: [MosKanbanBoard],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly version = MKB_VERSION;
}
