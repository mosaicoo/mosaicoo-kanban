import { describe, expect, it } from 'vitest';

import { KanbanRegistry } from '../registry/registry';
import { createBoard } from './board';

describe('regras de movimentação', () => {
  it('whitelist de transições: só o que está listado passa', () => {
    const board = createBoard({
      columns: ['novo', 'proposta', 'contrato', 'perdido'],
      rules: {
        transitions: [
          { from: 'novo', to: ['proposta', 'perdido'] },
          { from: 'proposta', to: 'contrato' },
        ],
      },
      items: [{ id: '1', column: 'novo' }],
    });
    expect(board.canMove('1', { column: 'proposta' })).toEqual({ ok: true });
    expect(board.canMove('1', { column: 'contrato' })).toEqual({
      ok: false,
      reason: 'transition-not-allowed',
    });
    // reordenar dentro da mesma coluna nunca é transição
    expect(board.canMove('1', { column: 'novo', index: 0 })).toEqual({ ok: true });
  });

  it('grupo locked não recebe nem libera itens', () => {
    const board = createBoard({
      columns: [{ id: 'aberto' }, { id: 'arquivado', locked: true }],
      items: [
        { id: '1', column: 'aberto' },
        { id: '2', column: 'arquivado' },
      ],
    });
    expect(board.canMove('1', { column: 'arquivado' })).toEqual({
      ok: false,
      reason: 'locked',
    });
    expect(board.canMove('2', { column: 'aberto' })).toEqual({
      ok: false,
      reason: 'locked',
    });
  });

  it('WIP limit bloqueia entrada acima do limite (mover e adicionar)', () => {
    const board = createBoard({
      columns: [{ id: 'todo' }, { id: 'doing', limit: 1 }],
      items: [
        { id: '1', column: 'todo' },
        { id: '2', column: 'doing' },
      ],
    });
    expect(board.canMove('1', { column: 'doing' })).toEqual({
      ok: false,
      reason: 'wip-limit',
    });
    expect(
      board.execute({ type: 'addItem', item: { id: '3' }, to: { column: 'doing' } }),
    ).toEqual({ ok: false, reason: 'wip-limit' });
    // reordenar dentro da coluna cheia é permitido (não é entrada)
    expect(board.canMove('2', { column: 'doing', index: 0 })).toEqual({ ok: true });
  });

  it('regra nomeada decide com contexto e devolve o motivo', () => {
    const registry = new KanbanRegistry().register(
      'rule:berco-livre',
      (ctx: { to: { lane?: string }; targetCount: number }) =>
        ctx.to.lane !== 'berco-1' || ctx.targetCount === 0 || 'berço ocupado',
    );
    const board = createBoard(
      {
        columns: ['fila', 'atracado'],
        lanes: ['berco-1', 'berco-2'],
        rules: { rules: ['rule:berco-livre'] },
        items: [
          { id: 'n1', column: 'atracado', lane: 'berco-1' },
          { id: 'n2', column: 'fila', lane: 'berco-2' },
        ],
      },
      { registry },
    );
    expect(board.canMove('n2', { column: 'atracado', lane: 'berco-1' })).toEqual({
      ok: false,
      reason: 'berço ocupado',
    });
    expect(board.canMove('n2', { column: 'atracado', lane: 'berco-2' })).toEqual({
      ok: true,
    });
  });

  it('regra não registrada falha explicitamente (não passa em silêncio)', () => {
    const board = createBoard({
      columns: ['a', 'b'],
      rules: { rules: ['rule:fantasma'] },
      items: [{ id: '1', column: 'a' }],
    });
    expect(board.canMove('1', { column: 'b' })).toEqual({
      ok: false,
      reason: 'regra não registrada: rule:fantasma',
    });
  });

  it('preview == commit: canMove e moveItem dão o mesmo veredito', () => {
    const board = createBoard({
      columns: [{ id: 'a' }, { id: 'b', limit: 0 }],
      items: [{ id: '1', column: 'a' }],
    });
    const preview = board.canMove('1', { column: 'b' });
    const commit = board.execute({ type: 'moveItem', itemId: '1', to: { column: 'b' } });
    expect(preview).toEqual(commit);
  });
});
