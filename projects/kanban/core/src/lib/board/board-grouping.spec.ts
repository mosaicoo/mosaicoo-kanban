import { describe, expect, it } from 'vitest';

import { createBoard } from './board';

describe('eixos e agrupamento', () => {
  it('eixo estático lista grupos declarados com contagem (vazios inclusos)', () => {
    const board = createBoard({
      columns: [{ id: 'todo', title: 'A Fazer' }, { id: 'doing' }, { id: 'done' }],
      items: [
        { id: '1', column: 'todo' },
        { id: '2', column: 'todo' },
      ],
    });
    expect(board.columns()).toEqual([
      { id: 'todo', title: 'A Fazer', count: 2, derived: false },
      { id: 'doing', count: 0, derived: false },
      { id: 'done', count: 0, derived: false },
    ]);
  });

  it('eixo derivado agrupa pelos valores do campo, em ordem de aparição', () => {
    const board = createBoard({
      columns: { field: 'terminal' },
      items: [
        { id: '1', terminal: 'T2' },
        { id: '2', terminal: 'T1' },
        { id: '3', terminal: 'T2' },
        { id: '4' }, // sem valor: fora dos grupos
      ],
    });
    expect(board.columns()).toEqual([
      { id: 'T2', count: 2, derived: true },
      { id: 'T1', count: 1, derived: true },
    ]);
    expect(board.itemsIn('T2').map((i) => i.id)).toEqual(['1', '3']);
  });

  it('sortGroups ordena os grupos derivados', () => {
    const board = createBoard({
      columns: { field: 'periodo', sortGroups: 'asc' },
      items: [
        { id: '1', periodo: '2026-03' },
        { id: '2', periodo: '2026-01' },
      ],
    });
    expect(board.columns().map((g) => g.id)).toEqual(['2026-01', '2026-03']);
  });

  it('eixo derivado aceita mover para grupo novo (o grupo nasce do valor)', () => {
    const board = createBoard({
      columns: { field: 'fase' },
      items: [{ id: '1', fase: 'novo' }],
    });
    const result = board.execute({
      type: 'moveItem',
      itemId: '1',
      to: { column: 'contrato' },
    });
    expect(result.ok).toBe(true);
    expect(board.columns().map((g) => g.id)).toEqual(['contrato']);
  });

  it('lanes: grade coluna × lane com contagens por eixo', () => {
    const board = createBoard({
      columns: ['fila', 'operando'],
      lanes: [{ id: 'T1' }, { id: 'T2' }],
      items: [
        { id: 'n1', column: 'fila', lane: 'T1' },
        { id: 'n2', column: 'fila', lane: 'T2' },
        { id: 'n3', column: 'operando', lane: 'T1' },
      ],
    });
    expect(board.lanes()?.map((g) => [g.id, g.count])).toEqual([
      ['T1', 2],
      ['T2', 1],
    ]);
    expect(board.itemsIn('fila').map((i) => i.id)).toEqual(['n1', 'n2']);
    expect(board.itemsIn('fila', 'T1').map((i) => i.id)).toEqual(['n1']);
  });

  it('lanes() é null sem eixo de lanes', () => {
    expect(createBoard({ columns: ['a'] }).lanes()).toBeNull();
  });

  it('sort da config ordena itens dentro da célula (e ignora index manual)', () => {
    const board = createBoard({
      columns: ['fila'],
      sort: { field: 'prioridade', direction: 'desc' },
      items: [
        { id: 'baixa', column: 'fila', prioridade: 1 },
        { id: 'alta', column: 'fila', prioridade: 9 },
        { id: 'media', column: 'fila', prioridade: 5 },
      ],
    });
    expect(board.itemsIn('fila').map((i) => i.id)).toEqual(['alta', 'media', 'baixa']);
  });
});
