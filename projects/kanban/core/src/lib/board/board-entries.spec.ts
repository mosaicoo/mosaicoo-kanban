import { describe, expect, it } from 'vitest';

import { KanbanRegistry } from '../registry/registry';
import { createBoard } from './board';

const seed = () =>
  createBoard({
    columns: ['novo', 'visita'],
    items: [
      {
        id: 'IMB-1',
        column: 'novo',
        acoes: [
          { id: 'a1', label: 'Entrar em contato', done: true },
          { id: 'a2', label: 'Agendar visita', done: false },
          { id: 'a3', label: 'Enviar proposta', done: false },
        ],
      },
      { id: 'IMB-2', column: 'visita', acoes: [{ id: 'b1', label: 'Documentos' }] },
    ],
  });

const ids = (board: ReturnType<typeof seed>, cardId: string, field = 'acoes') =>
  board.entries(cardId, field).map((e) => e.id);

describe('entries — leitura', () => {
  it('entries() lê o campo; ausente/malformado vira []', () => {
    const board = createBoard({
      columns: ['a'],
      items: [{ id: '1', column: 'a', quebrado: 'não-array', semId: [{ x: 1 }] }],
    });
    expect(board.entries('1', 'quebrado')).toEqual([]);
    expect(board.entries('1', 'semId')).toEqual([]);
    expect(board.entries('1', 'inexistente')).toEqual([]);
    expect(board.entries('zz', 'acoes')).toEqual([]);
  });
});

describe('moveEntry', () => {
  it('reordena dentro da mesma lista (índice entre as remanescentes)', () => {
    const board = seed();
    const result = board.execute({
      type: 'moveEntry',
      cardId: 'IMB-1',
      field: 'acoes',
      entryId: 'a3',
      index: 0,
    });
    expect(result).toEqual({ ok: true });
    expect(ids(board, 'IMB-1')).toEqual(['a3', 'a1', 'a2']);
  });

  it('move entre CARDS (some da origem, entra no destino na posição)', () => {
    const board = seed();
    board.execute({
      type: 'moveEntry',
      cardId: 'IMB-1',
      field: 'acoes',
      entryId: 'a2',
      index: 0,
      toCardId: 'IMB-2',
    });
    expect(ids(board, 'IMB-1')).toEqual(['a1', 'a3']);
    expect(ids(board, 'IMB-2')).toEqual(['a2', 'b1']);
  });

  it('move entre CAMPOS do mesmo card', () => {
    const board = createBoard({
      columns: ['a'],
      items: [
        { id: '1', column: 'a', pendentes: [{ id: 'x', label: 'X' }], feitas: [] },
      ],
    });
    board.execute({
      type: 'moveEntry',
      cardId: '1',
      field: 'pendentes',
      entryId: 'x',
      index: 0,
      toField: 'feitas',
    });
    expect(ids(board, '1', 'pendentes')).toEqual([]);
    expect(ids(board, '1', 'feitas')).toEqual(['x']);
  });

  it('recusas estruturais: card/entry inexistentes, id duplicado no destino', () => {
    const board = seed();
    expect(
      board.execute({ type: 'moveEntry', cardId: 'zz', field: 'acoes', entryId: 'a1', index: 0 }),
    ).toEqual({ ok: false, reason: 'not-found' });
    expect(
      board.execute({ type: 'moveEntry', cardId: 'IMB-1', field: 'acoes', entryId: 'zz', index: 0 }),
    ).toEqual({ ok: false, reason: 'entry-not-found' });
    // b1 já existe em IMB-2? não — duplicado: mover a1 para card que já tenha a1
    board.execute({
      type: 'addEntry',
      cardId: 'IMB-2',
      field: 'acoes',
      entry: { id: 'a1', label: 'clone' },
    });
    expect(
      board.execute({
        type: 'moveEntry',
        cardId: 'IMB-1',
        field: 'acoes',
        entryId: 'a1',
        index: 0,
        toCardId: 'IMB-2',
      }),
    ).toEqual({ ok: false, reason: 'duplicate-entry' });
  });

  it('regra nomeada (entryRules) decide com contexto — preview == commit', () => {
    const registry = new KanbanRegistry().register(
      'rule:limite-destino',
      (ctx: { targetCount: number }) => ctx.targetCount < 2 || 'destino cheio',
    );
    const board = createBoard(
      {
        columns: ['a'],
        rules: { entryRules: ['rule:limite-destino'] },
        items: [
          { id: '1', column: 'a', lista: [{ id: 'x1' }, { id: 'x2' }] },
          { id: '2', column: 'a', lista: [{ id: 'y1' }, { id: 'y2' }] },
        ],
      },
      { registry },
    );
    const cmd = { cardId: '1', field: 'lista', entryId: 'x1', index: 0, toCardId: '2' };
    expect(board.canMoveEntry(cmd)).toEqual({ ok: false, reason: 'destino cheio' });
    expect(board.execute({ type: 'moveEntry', ...cmd })).toEqual({
      ok: false,
      reason: 'destino cheio',
    });
    // dentro da própria lista (targetCount 1) passa
    expect(board.canMoveEntry({ cardId: '1', field: 'lista', entryId: 'x1', index: 1 })).toEqual({
      ok: true,
    });
  });

  it('readOnly e host.can bloqueiam; applyRemote ignora (LWW)', () => {
    const board = createBoard(
      {
        columns: ['a'],
        readOnly: true,
        items: [{ id: '1', column: 'a', lista: [{ id: 'x1' }, { id: 'x2' }] }],
      },
      { host: { can: () => false } },
    );
    expect(
      board.execute({ type: 'moveEntry', cardId: '1', field: 'lista', entryId: 'x2', index: 0 }),
    ).toEqual({ ok: false, reason: 'read-only' });
    expect(
      board.applyRemote({ type: 'moveEntry', cardId: '1', field: 'lista', entryId: 'x2', index: 0 }),
    ).toEqual({ ok: true });
    expect(ids(board, '1', 'lista')).toEqual(['x2', 'x1']);
    expect(board.canUndo).toBe(false); // remoto fora do histórico
  });
});

describe('addEntry / updateEntry / removeEntry', () => {
  it('add com índice, recusa id duplicado/vazio', () => {
    const board = seed();
    board.execute({
      type: 'addEntry',
      cardId: 'IMB-1',
      field: 'acoes',
      entry: { id: 'a4', label: 'Nova' },
      index: 1,
    });
    expect(ids(board, 'IMB-1')).toEqual(['a1', 'a4', 'a2', 'a3']);
    expect(
      board.execute({ type: 'addEntry', cardId: 'IMB-1', field: 'acoes', entry: { id: 'a1' } }),
    ).toEqual({ ok: false, reason: 'duplicate-entry' });
    expect(
      board.execute({ type: 'addEntry', cardId: 'IMB-1', field: 'acoes', entry: { id: '' } }),
    ).toEqual({ ok: false, reason: 'invalid-entry' });
  });

  it('update mescla mudanças (caso "check") e id é imutável', () => {
    const board = seed();
    board.execute({
      type: 'updateEntry',
      cardId: 'IMB-1',
      field: 'acoes',
      entryId: 'a2',
      changes: { done: true },
    });
    expect(board.entries('IMB-1', 'acoes')[1]).toMatchObject({ id: 'a2', done: true });
    expect(
      board.execute({
        type: 'updateEntry',
        cardId: 'IMB-1',
        field: 'acoes',
        entryId: 'a2',
        changes: { id: 'zz' },
      }),
    ).toEqual({ ok: false, reason: 'immutable-id' });
  });

  it('remove; imutabilidade do snapshot anterior preservada', () => {
    const board = seed();
    const before = board.state;
    board.execute({ type: 'removeEntry', cardId: 'IMB-1', field: 'acoes', entryId: 'a1' });
    expect(ids(board, 'IMB-1')).toEqual(['a2', 'a3']);
    const beforeCard = before.items.find((i) => i.id === 'IMB-1');
    expect((beforeCard?.['acoes'] as unknown[]).length).toBe(3);
  });
});

describe('entries — eventos e histórico', () => {
  it('before:entry-move cancelável; after:entry-move com from/to', () => {
    const board = seed();
    const log: string[] = [];
    board.on('before:entry-move', (ev) => {
      if (ev.data.entry.id === 'a1') ev.cancel('travado');
    });
    board.on('after:entry-move', (ev) =>
      log.push(`${ev.entry.id}:${ev.from.index}->${ev.to.index}`),
    );
    expect(
      board.execute({ type: 'moveEntry', cardId: 'IMB-1', field: 'acoes', entryId: 'a1', index: 2 }),
    ).toEqual({ ok: false, reason: 'travado' });
    board.execute({ type: 'moveEntry', cardId: 'IMB-1', field: 'acoes', entryId: 'a3', index: 0 });
    expect(log).toEqual(['a3:2->0']);
  });

  it('before:entry-update discrimina op e cancela', () => {
    const board = seed();
    const ops: string[] = [];
    board.on('before:entry-update', (ev) => {
      ops.push(ev.data.op);
      if (ev.data.op === 'remove') ev.cancel();
    });
    board.execute({ type: 'addEntry', cardId: 'IMB-2', field: 'acoes', entry: { id: 'n1' } });
    board.execute({
      type: 'updateEntry', cardId: 'IMB-2', field: 'acoes', entryId: 'n1', changes: { done: true },
    });
    expect(
      board.execute({ type: 'removeEntry', cardId: 'IMB-2', field: 'acoes', entryId: 'n1' }).ok,
    ).toBe(false);
    expect(ops).toEqual(['add', 'update', 'remove']);
    expect(ids(board, 'IMB-2')).toEqual(['b1', 'n1']); // remove cancelado
  });

  it('undo/redo: move (inclusive entre cards), add, update e remove', () => {
    const board = seed();
    board.execute({
      type: 'moveEntry', cardId: 'IMB-1', field: 'acoes', entryId: 'a1', index: 0, toCardId: 'IMB-2',
    });
    board.undo();
    expect(ids(board, 'IMB-1')).toEqual(['a1', 'a2', 'a3']); // voltou à posição 0
    expect(ids(board, 'IMB-2')).toEqual(['b1']);
    board.redo();
    expect(ids(board, 'IMB-2')).toEqual(['a1', 'b1']);
    board.undo();

    board.execute({
      type: 'updateEntry', cardId: 'IMB-1', field: 'acoes', entryId: 'a2', changes: { done: true },
    });
    board.undo();
    expect(board.entries('IMB-1', 'acoes')[1]?.['done']).toBe(false);

    board.execute({ type: 'removeEntry', cardId: 'IMB-1', field: 'acoes', entryId: 'a2' });
    board.undo();
    expect(ids(board, 'IMB-1')).toEqual(['a1', 'a2', 'a3']); // restaurada na posição
  });
});
