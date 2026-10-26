import { Component, signal, ChangeDetectionStrategy } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { BoardConfig } from '@mosaicoo/kanban/core';

import { MosKanbanDesigner } from './mos-kanban-designer';

@Component({
  imports: [MosKanbanDesigner],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <mos-kanban-designer [config]="config()" storageKey="" (configChange)="emitted = $event" />
  `,
})
class Host {
  readonly config = signal<BoardConfig | null>(null);
  emitted: BoardConfig | null = null;
}

const CONFIG: BoardConfig = {
  columns: [
    { id: 'novo', title: 'Novo' },
    { id: 'feito', title: 'Feito' },
  ],
  items: [{ id: 'x', column: 'novo', title: 'Cartão X' }],
};

describe('MosKanbanDesigner', () => {
  let host: Host;
  let el: HTMLElement;

  const render = async () => {
    const fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    return fixture;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
  });

  it('renderiza toolbar, abas e preview com a config default', async () => {
    await render();
    expect(el.textContent).toContain('Designer do Board');
    expect(el.textContent).toContain('Config válida');
    expect(el.querySelector('mos-kanban-board')).toBeTruthy();
    // preview mostra as colunas do default do store
    expect(el.textContent).toContain('A Fazer');
  });

  it('config de entrada alimenta o preview e emite configChange', async () => {
    const fixture = await render();
    host.config.set(CONFIG);
    await fixture.whenStable();
    expect(el.textContent).toContain('Novo');
    expect(el.textContent).toContain('Cartão X');
    expect(host.emitted).not.toBeNull();
    expect(JSON.stringify(host.emitted!.columns)).toContain('feito');
  });
});
