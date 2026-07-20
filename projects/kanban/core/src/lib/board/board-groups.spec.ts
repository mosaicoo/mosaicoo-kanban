import { describe, expect, it } from 'vitest';

import { GroupMoveEventData } from '../model/types';
import { createBoard } from './board';

const reorderable = () =>
  createBoard({
    columns: {
      reorderable: true,
      groups: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
    },
    items: [
      { id: '1', column: 'a' },
      { id: '2', column: 'b' },
    ],
  });

const ids = (groups: { id: string }[]) => groups.map((g) => g.id);

describe('moveGroup — reordenação de colunas', () => {
  it('reordena e reflete em columns() e no estado', () => {
    const board = reorderable();
    expect(ids(board.columns())).toEqual(['a', 'b', 'c']);
    expect(board.execute({ type: 'moveGroup', axis: 'columns', groupId: 'c', index: 0 })).toEqual(
      { ok: true },
    );
    expect(ids(board.columns())).toEqual(['c', 'a', 'b']);
    expect(board.state.columnOrder).toEqual(['c', 'a', 'b']);
    // itens seguem seus grupos (contagens intactas)
    expect(board.columns().find((g) => g.id === 'a')?.count).toBe(1);
  });

  it('index é clampado; no-op quando não muda', () => {
    const board = reorderable();
    board.execute({ type: 'moveGroup', axis: 'columns', groupId: 'a', index: 99 });
    expect(ids(board.columns())).toEqual(['b', 'c', 'a']);
    const before = board.state;
    board.execute({ type: 'moveGroup', axis: 'columns', groupId: 'a', index: 2 });
    expect(board.state).toBe(before); // no-op não gera novo snapshot
  });

  it('recusa eixo não opt-in, grupo inexistente e derivado', () => {
    const fixed = createBoard({ columns: ['a', 'b'], items: [] });
    expect(fixed.execute({ type: 'moveGroup', axis: 'columns', groupId: 'a', index: 1 })).toEqual(
      { ok: false, reason: 'not-reorderable' },
    );
    const board = reorderable();
    expect(board.execute({ type: 'moveGroup', axis: 'columns', groupId: 'zz', index: 0 })).toEqual(
      { ok: false, reason: 'unknown-group' },
    );
    expect(board.execute({ type: 'moveGroup', axis: 'lanes', groupId: 'a', index: 0 })).toEqual(
      { ok: false, reason: 'unknown-group' },
    );
  });

  it('sortGroups desliga o reorder (ordem é calculada)', () => {
    const board = createBoard({
      columns: { reorderable: true, sortGroups: 'asc', groups: [{ id: 'b' }, { id: 'a' }] },
    });
    expect(board.isReorderable('columns')).toBe(false);
    expect(board.canMoveGroup('columns', 'a', 0)).toEqual({
      ok: false,
      reason: 'not-reorderable',
    });
  });

  it('readOnly bloqueia; canMoveGroup == commit (preview)', () => {
    const board = reorderable();
    board.execute({ type: 'setReadOnly', readOnly: true });
    const preview = board.canMoveGroup('columns', 'a', 2);
    const commit = board.execute({ type: 'moveGroup', axis: 'columns', groupId: 'a', index: 2 });
    expect(preview).toEqual({ ok: false, reason: 'read-only' });
    expect(preview).toEqual(commit);
  });
});

describe('moveGroup — lanes', () => {
  it('reordena lanes reorderable', () => {
    const board = createBoard({
      columns: ['fila'],
      lanes: { reorderable: true, groups: [{ id: 'T1' }, { id: 'T2' }, { id: 'T3' }] },
      items: [{ id: 'n1', column: 'fila', lane: 'T2' }],
    });
    board.execute({ type: 'moveGroup', axis: 'lanes', groupId: 'T3', index: 0 });
    expect(ids(board.lanes()!)).toEqual(['T3', 'T1', 'T2']);
  });
});

describe('moveGroup — eventos e histórico', () => {
  it('before:group-move cancelável aborta', () => {
    const board = reorderable();
    board.on('before:group-move', (ev) => ev.cancel('bloqueado'));
    expect(board.execute({ type: 'moveGroup', axis: 'columns', groupId: 'a', index: 2 })).toEqual(
      { ok: false, reason: 'bloqueado' },
    );
    expect(ids(board.columns())).toEqual(['a', 'b', 'c']);
  });

  it('after:group-move entrega a nova ordem', () => {
    const board = reorderable();
    const events: GroupMoveEventData[] = [];
    board.on('after:group-move', (ev) => events.push(ev));
    board.execute({ type: 'moveGroup', axis: 'columns', groupId: 'a', index: 2 });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ axis: 'columns', groupId: 'a', from: 0, to: 2 });
    expect(events[0]?.order).toEqual(['b', 'c', 'a']);
  });

  it('undo/redo restauram a ordem', () => {
    const board = reorderable();
    board.execute({ type: 'moveGroup', axis: 'columns', groupId: 'a', index: 2 });
    expect(ids(board.columns())).toEqual(['b', 'c', 'a']);
    board.undo();
    expect(ids(board.columns())).toEqual(['a', 'b', 'c']);
    board.redo();
    expect(ids(board.columns())).toEqual(['b', 'c', 'a']);
  });

  it('applyRemote reordena sem histórico nem enforce (LWW)', () => {
    const board = createBoard({
      columns: ['a', 'b', 'c'], // NÃO reorderable
      readOnly: true,
      items: [],
    });
    expect(board.applyRemote({ type: 'moveGroup', axis: 'columns', groupId: 'c', index: 0 })).toEqual(
      { ok: true },
    );
    expect(ids(board.columns())).toEqual(['c', 'a', 'b']);
    expect(board.canUndo).toBe(false);
  });
});
