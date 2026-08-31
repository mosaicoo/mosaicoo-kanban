import { describe, expect, it } from 'vitest';

import { createBoard } from './board';

const board3 = () =>
  createBoard({
    columns: ['todo', 'doing', 'done'],
    items: [
      { id: 'a', column: 'todo' },
      { id: 'b', column: 'todo' },
      { id: 'c', column: 'doing' },
    ],
  });

describe('createBoard', () => {
  it('lança em config inválida (fail fast)', () => {
    expect(() => createBoard({ columns: [] })).toThrow(/columns/);
  });

  it('estado é imutável (snapshots congelados)', () => {
    const board = board3();
    expect(Object.isFrozen(board.state)).toBe(true);
    expect(Object.isFrozen(board.state.items)).toBe(true);
    expect(Object.isFrozen(board.state.items[0])).toBe(true);
  });

  it('duas instâncias não compartilham NADA (higiene de instância)', () => {
    const one = board3();
    const two = board3();
    one.execute({ type: 'removeItem', itemId: 'a' });
    expect(one.state.items).toHaveLength(2);
    expect(two.state.items).toHaveLength(3);
    one.registry.register('rule:x', () => true);
    expect(two.registry.has('rule:x')).toBe(false);
  });
});

describe('moveItem', () => {
  it('move entre colunas atualizando o campo do eixo', () => {
    const board = board3();
    const result = board.execute({ type: 'moveItem', itemId: 'a', to: { column: 'done' } });
    expect(result.ok).toBe(true);
    expect(board.getItem('a')?.['column']).toBe('done');
    expect(board.itemsIn('done').map((i) => i.id)).toEqual(['a']);
  });

  it('reordena dentro da célula pelo index (ordem manual)', () => {
    const board = board3();
    board.execute({ type: 'moveItem', itemId: 'b', to: { column: 'todo', index: 0 } });
    expect(board.itemsIn('todo').map((i) => i.id)).toEqual(['b', 'a']);
  });

  it('index ausente = fim da célula de destino', () => {
    const board = board3();
    board.execute({ type: 'moveItem', itemId: 'c', to: { column: 'todo' } });
    expect(board.itemsIn('todo').map((i) => i.id)).toEqual(['a', 'b', 'c']);
  });

  it('recusa item inexistente, coluna desconhecida e lane sem eixo', () => {
    const board = board3();
    expect(board.execute({ type: 'moveItem', itemId: 'zz', to: { column: 'done' } })).toEqual({
      ok: false,
      reason: 'not-found',
    });
    expect(board.execute({ type: 'moveItem', itemId: 'a', to: { column: 'xx' } })).toEqual({
      ok: false,
      reason: 'unknown-group',
    });
    expect(board.execute({ type: 'moveItem', itemId: 'a', to: { lane: 'l1' } })).toEqual({
      ok: false,
      reason: 'unknown-group',
    });
  });

  it('respeita readOnly (comando e canMove)', () => {
    const board = board3();
    board.execute({ type: 'setReadOnly', readOnly: true });
    expect(board.execute({ type: 'moveItem', itemId: 'a', to: { column: 'done' } })).toEqual({
      ok: false,
      reason: 'read-only',
    });
    expect(board.canMove('a', { column: 'done' })).toEqual({ ok: false, reason: 'read-only' });
    board.execute({ type: 'setReadOnly', readOnly: false });
    expect(board.canMove('a', { column: 'done' })).toEqual({ ok: true });
  });

  it('move entre células coluna × lane', () => {
    const board = createBoard({
      columns: ['fila', 'operando'],
      lanes: ['berco-1', 'berco-2'],
      items: [
        { id: 'navio-1', column: 'fila', lane: 'berco-1' },
        { id: 'navio-2', column: 'fila', lane: 'berco-2' },
      ],
    });
    board.execute({
      type: 'moveItem',
      itemId: 'navio-1',
      to: { column: 'operando', lane: 'berco-2' },
    });
    expect(board.itemsIn('operando', 'berco-2').map((i) => i.id)).toEqual(['navio-1']);
    expect(board.itemsIn('fila', 'berco-1')).toEqual([]);
  });
});

describe('addItem / updateItem / removeItem', () => {
  it('adiciona com destino e index', () => {
    const board = board3();
    const result = board.execute({
      type: 'addItem',
      item: { id: 'd' },
      to: { column: 'todo', index: 1 },
    });
    expect(result.ok).toBe(true);
    expect(board.itemsIn('todo').map((i) => i.id)).toEqual(['a', 'd', 'b']);
  });

  it('recusa id duplicado, id vazio e coluna desconhecida', () => {
    const board = board3();
    expect(board.execute({ type: 'addItem', item: { id: 'a' } }).ok).toBe(false);
    expect(board.execute({ type: 'addItem', item: { id: '' } }).ok).toBe(false);
    expect(
      board.execute({ type: 'addItem', item: { id: 'z', column: 'xx' } }).ok,
    ).toBe(false);
  });

  it('atualiza campos preservando imutabilidade do snapshot anterior', () => {
    const board = board3();
    const before = board.state;
    board.execute({ type: 'updateItem', itemId: 'a', changes: { title: 'Nova' } });
    expect(board.getItem('a')?.['title']).toBe('Nova');
    expect(before.items.find((i) => i.id === 'a')?.['title']).toBeUndefined();
  });

  it('update que muda o campo do eixo passa pelas regras de movimento', () => {
    const board = createBoard({
      columns: ['a', 'b'],
      rules: { transitions: [{ from: 'b', to: 'a' }] }, // a→b proibido
      items: [{ id: '1', column: 'a' }],
    });
    expect(
      board.execute({ type: 'updateItem', itemId: '1', changes: { column: 'b' } }),
    ).toEqual({ ok: false, reason: 'transition-not-allowed' });
  });

  it('id é imutável via update', () => {
    const board = board3();
    expect(
      board.execute({ type: 'updateItem', itemId: 'a', changes: { id: 'zz' } }),
    ).toEqual({ ok: false, reason: 'immutable-id' });
  });

  it('remove e limpa a seleção do removido', () => {
    const board = board3();
    board.execute({ type: 'setSelection', itemIds: ['a', 'b'] });
    board.execute({ type: 'removeItem', itemId: 'a' });
    expect(board.getItem('a')).toBeUndefined();
    expect(board.state.selection).toEqual(['b']);
  });
});

describe('comandos de visão', () => {
  it('setSelection ignora ids inexistentes e deduplica', () => {
    const board = board3();
    board.execute({ type: 'setSelection', itemIds: ['a', 'a', 'zz'] });
    expect(board.state.selection).toEqual(['a']);
  });

  it('setFilters + visibleItemsIn/isVisible', () => {
    const board = createBoard({
      columns: ['todo'],
      items: [
        { id: '1', column: 'todo', tipo: 'bug', title: 'Corrigir login' },
        { id: '2', column: 'todo', tipo: 'feature', title: 'Nova tela' },
      ],
    });
    board.execute({ type: 'setFilters', filters: [{ field: 'tipo', equals: 'bug' }] });
    expect(board.visibleItemsIn('todo').map((i) => i.id)).toEqual(['1']);
    board.execute({ type: 'setFilters', filters: [{ text: 'nova' }] });
    expect(board.visibleItemsIn('todo').map((i) => i.id)).toEqual(['2']);
    board.execute({ type: 'setFilters', filters: [{ rule: 'filter:naoRegistrado' }] });
    expect(board.visibleItemsIn('todo')).toHaveLength(2); // regra ausente não filtra
  });

  it('filtro de texto ignora caixa E acento (busca em pt-BR)', () => {
    const board = createBoard({
      columns: ['todo'],
      items: [
        { id: '1', column: 'todo', responsavel: 'Marcos Vinícius Tavares' },
        { id: '2', column: 'todo', cidade: 'São Gonçalo' },
      ],
    });
    const ids = (text: string) => {
      board.execute({ type: 'setFilters', filters: [{ text }] });
      return board.visibleItemsIn('todo').map((i) => i.id);
    };

    // quem procura não digita acento — é o caso que motivou a correção
    expect(ids('vinicius')).toEqual(['1']);
    // e quem digita continua achando (não trocamos um problema por outro)
    expect(ids('Vinícius')).toEqual(['1']);
    expect(ids('VINICIUS')).toEqual(['1']);
    expect(ids('sao goncalo')).toEqual(['2']);
    expect(ids('São Gonçalo')).toEqual(['2']);
    // normalizar não pode virar "casa com tudo"
    expect(ids('xyz')).toEqual([]);
  });

  it('filtro de texto respeita `fields` explícito', () => {
    const board = createBoard({
      columns: ['todo'],
      items: [
        { id: '1', column: 'todo', title: 'Ana', responsavel: 'Vinícius' },
        { id: '2', column: 'todo', title: 'Vinicius', responsavel: 'Ana' },
      ],
    });
    board.execute({ type: 'setFilters', filters: [{ text: 'vinicius', fields: ['title'] }] });
    // só o campo indicado é varrido — o item 1 casa apenas em `responsavel`
    expect(board.visibleItemsIn('todo').map((i) => i.id)).toEqual(['2']);
  });

  it('filtro por predicado nomeado no registry', () => {
    const board = board3();
    board.registry.register('filter:soA', (item: { id: string }) => item.id === 'a');
    board.execute({ type: 'setFilters', filters: [{ rule: 'filter:soA' }] });
    expect(board.visibleItemsIn('todo').map((i) => i.id)).toEqual(['a']);
  });
});

describe('destroy', () => {
  it('recusa comandos e para de notificar', () => {
    const board = board3();
    let calls = 0;
    board.subscribe(() => calls++);
    board.destroy();
    expect(board.execute({ type: 'removeItem', itemId: 'a' })).toEqual({
      ok: false,
      reason: 'destroyed',
    });
    expect(calls).toBe(0);
  });
});
