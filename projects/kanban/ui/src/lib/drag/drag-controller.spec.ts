import { describe, expect, it } from 'vitest';

import { createBoard } from '@mosaicoo/kanban/core';

import { canEnterCell, executeDrop, resolveDropIndex } from './drag-controller';

const makeBoard = () =>
  createBoard({
    columns: [{ id: 'todo' }, { id: 'doing', limit: 1 }, { id: 'done' }],
    items: [
      { id: 'a', column: 'todo', tipo: 'bug' },
      { id: 'b', column: 'todo', tipo: 'feature' },
      { id: 'c', column: 'todo', tipo: 'bug' },
      { id: 'd', column: 'doing', tipo: 'bug' },
    ],
  });

describe('canEnterCell', () => {
  it('espelha o veredito do core (WIP cheio bloqueia)', () => {
    const board = makeBoard();
    expect(canEnterCell(board, 'a', 'done')).toBe(true);
    expect(canEnterCell(board, 'a', 'doing')).toBe(false);
  });

  it('avalia a CÉLULA quando há lanes (regra nomeada por lane)', () => {
    const board = createBoard({
      columns: ['fila', 'atracado'],
      lanes: [{ id: 'b1', limit: 1 }, { id: 'b2' }],
      items: [
        { id: 'n1', column: 'atracado', lane: 'b1' },
        { id: 'n2', column: 'fila', lane: 'b2' },
      ],
    });
    expect(canEnterCell(board, 'n2', 'atracado', 'b1')).toBe(false); // lane cheia
    expect(canEnterCell(board, 'n2', 'atracado', 'b2')).toBe(true);
  });
});

describe('executeDrop com lanes', () => {
  it('move para a célula coluna × lane', () => {
    const board = createBoard({
      columns: ['fila', 'atracado'],
      lanes: ['b1', 'b2'],
      items: [{ id: 'n1', column: 'fila', lane: 'b1' }],
    });
    expect(executeDrop(board, 'n1', 'atracado', 0, 'b2').ok).toBe(true);
    expect(board.itemsIn('atracado', 'b2').map((i) => i.id)).toEqual(['n1']);
  });
});

describe('resolveDropIndex', () => {
  it('sem filtro: índice visual = índice da célula', () => {
    const board = makeBoard();
    expect(resolveDropIndex(board, 'c', 'todo', 0)).toBe(0);
    expect(resolveDropIndex(board, 'c', 'todo', 1)).toBe(1);
  });

  it('fim da lista → undefined (fim da célula)', () => {
    const board = makeBoard();
    expect(resolveDropIndex(board, 'a', 'done', 0)).toBeUndefined();
    expect(resolveDropIndex(board, 'a', 'todo', 2)).toBeUndefined();
  });

  it('com filtro ativo, mapeia o índice VISUAL para a ordem real da célula', () => {
    const board = makeBoard();
    board.execute({ type: 'setFilters', filters: [{ field: 'tipo', equals: 'bug' }] });
    // visíveis em todo (sem 'd'): [a, c] — soltar 'd' na posição 1 = antes de 'c',
    // que na ordem REAL da célula [a, b, c] é o índice 2
    expect(resolveDropIndex(board, 'd', 'todo', 1)).toBe(2);
  });
});

describe('executeDrop', () => {
  it('executa o moveItem com índice mapeado', () => {
    const board = makeBoard();
    const result = executeDrop(board, 'c', 'todo', 0);
    expect(result.ok).toBe(true);
    expect(board.itemsIn('todo').map((i) => i.id)).toEqual(['c', 'a', 'b']);
  });

  it('preview == commit: drop recusado devolve o mesmo motivo do canMove', () => {
    const board = makeBoard();
    expect(executeDrop(board, 'a', 'doing', 0)).toEqual(board.canMove('a', { column: 'doing' }));
  });
});
