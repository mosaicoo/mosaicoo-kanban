import { describe, expect, it } from 'vitest';

import { createBoard } from './board';

const config = {
  columns: [{ id: 'todo' }, { id: 'doing', limit: 1, locked: false }, { id: 'done' }],
  items: [
    { id: 'a', column: 'todo' },
    { id: 'b', column: 'doing' },
  ],
};

describe('contexto do host (permissões)', () => {
  it('can(action) === false bloqueia com forbidden (preview == commit)', () => {
    const board = createBoard(config, {
      host: { can: (action) => action !== 'move' && action !== 'remove' },
    });
    expect(board.canMove('a', { column: 'done' })).toEqual({
      ok: false,
      reason: 'forbidden',
    });
    expect(board.execute({ type: 'moveItem', itemId: 'a', to: { column: 'done' } })).toEqual({
      ok: false,
      reason: 'forbidden',
    });
    expect(board.execute({ type: 'removeItem', itemId: 'a' })).toEqual({
      ok: false,
      reason: 'forbidden',
    });
    // add/update seguem permitidos
    expect(board.execute({ type: 'addItem', item: { id: 'c', column: 'todo' } }).ok).toBe(true);
    expect(board.execute({ type: 'updateItem', itemId: 'a', changes: { x: 1 } }).ok).toBe(true);
  });

  it('can recebe o item e decide por item', () => {
    const board = createBoard(config, {
      host: { can: (_action, item) => item?.id !== 'b' },
    });
    expect(board.canMove('a', { column: 'done' }).ok).toBe(true);
    expect(board.canMove('b', { column: 'done' })).toEqual({
      ok: false,
      reason: 'forbidden',
    });
  });

  it('undo também respeita as permissões atuais', () => {
    let allowed = true;
    const board = createBoard(config, { host: { can: () => allowed } });
    board.execute({ type: 'moveItem', itemId: 'a', to: { column: 'done' } });
    allowed = false;
    expect(board.undo()).toEqual({ ok: false, reason: 'forbidden' });
    allowed = true;
    expect(board.undo()).toEqual({ ok: true });
  });
});

describe('applyRemote', () => {
  it('aplica sem histórico, sem before:* e sem passar por regras/readOnly', () => {
    const board = createBoard({
      columns: [{ id: 'todo' }, { id: 'doing', limit: 0, locked: true }],
      readOnly: true,
      items: [{ id: 'a', column: 'todo' }],
    });
    let beforeFired = false;
    board.on('before:move', () => (beforeFired = true));
    const afterMoves: string[] = [];
    board.on('after:move', (ev) => afterMoves.push(ev.item.id));

    // readOnly + locked + WIP 0: o comando local falharia por 3 motivos
    const result = board.applyRemote({
      type: 'moveItem',
      itemId: 'a',
      to: { column: 'doing' },
    });
    expect(result).toEqual({ ok: true });
    expect(board.getItem('a')?.['column']).toBe('doing');
    expect(beforeFired).toBe(false);
    expect(afterMoves).toEqual(['a']);
    expect(board.canUndo).toBe(false); // fora do histórico local
  });

  it('ainda valida a ESTRUTURA (item/grupo existem, id duplicado)', () => {
    const board = createBoard({ columns: ['a'], items: [{ id: '1', column: 'a' }] });
    expect(board.applyRemote({ type: 'moveItem', itemId: 'zz', to: { column: 'a' } })).toEqual(
      { ok: false, reason: 'not-found' },
    );
    expect(board.applyRemote({ type: 'moveItem', itemId: '1', to: { column: 'xx' } })).toEqual(
      { ok: false, reason: 'unknown-group' },
    );
    expect(board.applyRemote({ type: 'addItem', item: { id: '1' } })).toEqual({
      ok: false,
      reason: 'duplicate-id',
    });
  });

  it('comandos de visão não são aceitos como remotos', () => {
    const board = createBoard({ columns: ['a'] });
    expect(board.applyRemote({ type: 'setReadOnly', readOnly: true })).toEqual({
      ok: false,
      reason: 'unsupported-remote-command',
    });
  });
});
