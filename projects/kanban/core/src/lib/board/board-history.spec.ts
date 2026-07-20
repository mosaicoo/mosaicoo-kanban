import { describe, expect, it } from 'vitest';

import { CancelableEvent, MoveEventData } from '../model/types';
import { createBoard } from './board';

const board2 = () =>
  createBoard({
    columns: ['todo', 'done'],
    items: [
      { id: 'a', column: 'todo' },
      { id: 'b', column: 'todo' },
    ],
  });

describe('eventos', () => {
  it('before:move cancelável aborta com o motivo; after:move não dispara', () => {
    const board = board2();
    const after: MoveEventData[] = [];
    board.on('before:move', (ev) => ev.cancel('bloqueado pelo host'));
    board.on('after:move', (ev) => after.push(ev));
    const result = board.execute({ type: 'moveItem', itemId: 'a', to: { column: 'done' } });
    expect(result).toEqual({ ok: false, reason: 'bloqueado pelo host' });
    expect(after).toHaveLength(0);
    expect(board.getItem('a')?.['column']).toBe('todo');
  });

  it('after:* e change disparam na ordem, com estado novo', () => {
    const board = board2();
    const log: string[] = [];
    board.on('change', (state) => log.push(`change:${state.items.length}`));
    board.on('after:add', () => log.push('after:add'));
    board.on('after:remove', () => log.push('after:remove'));
    board.execute({ type: 'addItem', item: { id: 'c', column: 'todo' } });
    board.execute({ type: 'removeItem', itemId: 'c' });
    expect(log).toEqual(['change:3', 'after:add', 'change:2', 'after:remove']);
  });

  it('before:update/before:remove canceláveis', () => {
    const board = board2();
    board.on('before:update', (ev: CancelableEvent<unknown>) => ev.cancel());
    board.on('before:remove', (ev: CancelableEvent<unknown>) => ev.cancel());
    expect(
      board.execute({ type: 'updateItem', itemId: 'a', changes: { x: 1 } }).ok,
    ).toBe(false);
    expect(board.execute({ type: 'removeItem', itemId: 'a' }).ok).toBe(false);
  });

  it('unsubscribe corta o handler', () => {
    const board = board2();
    let calls = 0;
    const off = board.on('change', () => calls++);
    board.execute({ type: 'removeItem', itemId: 'a' });
    off();
    board.execute({ type: 'removeItem', itemId: 'b' });
    expect(calls).toBe(1);
  });
});

describe('undo / redo', () => {
  it('desfaz e refaz um movimento restaurando a POSIÇÃO na célula', () => {
    const board = board2();
    board.execute({ type: 'moveItem', itemId: 'a', to: { column: 'done' } });
    expect(board.undo()).toEqual({ ok: true });
    expect(board.itemsIn('todo').map((i) => i.id)).toEqual(['a', 'b']); // 'a' de volta ao topo
    expect(board.redo()).toEqual({ ok: true });
    expect(board.itemsIn('done').map((i) => i.id)).toEqual(['a']);
  });

  it('desfaz add (remove) e remove (restaura na mesma posição global)', () => {
    const board = board2();
    board.execute({ type: 'addItem', item: { id: 'c', column: 'done' } });
    board.undo();
    expect(board.getItem('c')).toBeUndefined();

    board.execute({ type: 'removeItem', itemId: 'a' });
    board.undo();
    expect(board.state.items.map((i) => i.id)).toEqual(['a', 'b']);
  });

  it('desfaz update restaurando os valores anteriores (inclusive ausentes)', () => {
    const board = board2();
    board.execute({ type: 'updateItem', itemId: 'a', changes: { title: 'X' } });
    board.undo();
    expect(board.getItem('a')?.['title']).toBeUndefined();
  });

  it('novo comando limpa o redo; canUndo/canRedo refletem as pilhas', () => {
    const board = board2();
    expect(board.canUndo).toBe(false);
    board.execute({ type: 'moveItem', itemId: 'a', to: { column: 'done' } });
    board.undo();
    expect(board.canRedo).toBe(true);
    board.execute({ type: 'removeItem', itemId: 'b' });
    expect(board.canRedo).toBe(false);
  });

  it('undo revalida o estado atual: se algo bloqueia agora, o undo falha', () => {
    const board = board2();
    board.execute({ type: 'moveItem', itemId: 'a', to: { column: 'done' } });
    // setReadOnly é comando de visão (fora do histórico) — bloqueia o undo
    board.execute({ type: 'setReadOnly', readOnly: true });
    expect(board.undo()).toEqual({ ok: false, reason: 'read-only' });
    expect(board.canUndo).toBe(true); // a entrada volta para a pilha
    board.execute({ type: 'setReadOnly', readOnly: false });
    expect(board.undo()).toEqual({ ok: true });
    expect(board.getItem('a')?.['column']).toBe('todo');
  });

  it('comandos de visão (filtros/seleção) não entram no histórico', () => {
    const board = board2();
    board.execute({ type: 'setFilters', filters: [{ text: 'x' }] });
    board.execute({ type: 'setSelection', itemIds: ['a'] });
    expect(board.canUndo).toBe(false);
  });
});
