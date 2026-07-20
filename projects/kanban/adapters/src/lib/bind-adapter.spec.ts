import { describe, expect, it, vi } from 'vitest';

import { BoardConfig } from '@mosaicoo/kanban/core';

import { bindAdapter, loadBoard } from './bind-adapter';
import { KanbanChange } from './data-adapter';
import { LocalStorageKanbanAdapter } from './local-storage-adapter';
import { MemoryKanbanAdapter } from './memory-adapter';
import { RestKanbanAdapter } from './rest-adapter';

const seed: BoardConfig = {
  columns: ['todo', 'done'],
  items: [
    { id: 'a', column: 'todo' },
    { id: 'b', column: 'todo' },
  ],
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('loadBoard + MemoryKanbanAdapter (fluxo otimista)', () => {
  it('carrega do adapter e persiste cada mudança na ordem', async () => {
    const adapter = new MemoryKanbanAdapter(seed);
    const board = await loadBoard(adapter);
    expect(board.state.items).toHaveLength(2);

    board.execute({ type: 'moveItem', itemId: 'a', to: { column: 'done' } });
    board.execute({ type: 'removeItem', itemId: 'b' });
    await flush();

    expect(adapter.items.map((i) => [i.id, i['column']])).toEqual([['a', 'done']]);
  });

  it('undo/redo também persistem (são mudanças como quaisquer outras)', async () => {
    const adapter = new MemoryKanbanAdapter(seed);
    const board = await loadBoard(adapter);
    board.execute({ type: 'moveItem', itemId: 'a', to: { column: 'done' } });
    board.undo();
    await flush();
    expect(adapter.items.find((i) => i.id === 'a')?.['column']).toBe('todo');
  });

  it('persist rejeitado → rollback automático + onPersistError', async () => {
    const errors: string[] = [];
    const adapter = new MemoryKanbanAdapter(seed, {
      failOn: (change) => change.type === 'move',
    });
    const board = await loadBoard(adapter, {
      onPersistError: (_e, change) => errors.push(change.type),
    });

    const result = board.execute({ type: 'moveItem', itemId: 'a', to: { column: 'done' } });
    expect(result.ok).toBe(true); // otimista: aplicou local primeiro
    await flush();

    expect(errors).toEqual(['move']);
    expect(board.getItem('a')?.['column']).toBe('todo'); // voltou
    expect(board.canUndo).toBe(true); // rollback NÃO polui o histórico…
    expect(adapter.items.find((i) => i.id === 'a')?.['column']).toBe('todo');
  });

  it('rollback não gera novo persist (sem eco)', async () => {
    const persisted: string[] = [];
    const adapter = new MemoryKanbanAdapter(seed, { failOn: () => true });
    const spy = adapter.persist.bind(adapter);
    vi.spyOn(adapter, 'persist').mockImplementation((change: KanbanChange) => {
      persisted.push(change.type);
      return spy(change);
    });
    const board = await loadBoard(adapter, { rollbackOnError: true });
    board.execute({ type: 'removeItem', itemId: 'a' });
    await flush();
    expect(persisted).toEqual(['remove']); // só a mudança original
    expect(board.getItem('a')).toBeTruthy();
  });

  it('tempo real: emitRemote aplica sem persistir e fora do undo', async () => {
    const adapter = new MemoryKanbanAdapter(seed);
    const persisted: KanbanChange[] = [];
    vi.spyOn(adapter, 'persist').mockImplementation((change) => {
      persisted.push(change);
      return Promise.resolve();
    });
    const board = await loadBoard(adapter);

    adapter.emitRemote({
      type: 'move',
      item: { id: 'a', column: 'todo' },
      from: { column: 'todo' },
      to: { column: 'done' },
      items: [],
    });
    await flush();

    expect(board.getItem('a')?.['column']).toBe('done');
    expect(board.canUndo).toBe(false);
    expect(persisted).toHaveLength(0);
  });

  it('unbind desliga persistência e tempo real', async () => {
    const adapter = new MemoryKanbanAdapter(seed);
    const board = await loadBoard(adapter); // binder interno do loadBoard…
    // …mas testamos um bind explícito e seu unbind
    const persisted: string[] = [];
    vi.spyOn(adapter, 'persist').mockImplementation((change) => {
      persisted.push(change.type);
      return Promise.resolve();
    });
    const unbind = bindAdapter(board, adapter);
    unbind();
    board.execute({ type: 'removeItem', itemId: 'a' });
    await flush();
    expect(persisted).toEqual(['remove']); // só o binder do loadBoard segue vivo
  });
});

describe('LocalStorageKanbanAdapter', () => {
  it('persiste e recarrega o snapshot (round-trip)', async () => {
    localStorage.clear();
    const adapter = new LocalStorageKanbanAdapter('mkb-test', seed);
    const board = await loadBoard(adapter);
    board.execute({ type: 'moveItem', itemId: 'a', to: { column: 'done' } });
    await flush();

    const again = await new LocalStorageKanbanAdapter('mkb-test', seed).load();
    expect(again.items?.find((i) => i.id === 'a')?.['column']).toBe('done');

    adapter.clear();
    const reset = await new LocalStorageKanbanAdapter('mkb-test', seed).load();
    expect(reset.items?.find((i) => i.id === 'a')?.['column']).toBe('todo');
  });

  it('persiste a reordenação de grupos (ordem sobrevive ao reload)', async () => {
    localStorage.clear();
    const seedR: BoardConfig = {
      columns: { reorderable: true, groups: [{ id: 'todo' }, { id: 'done' }, { id: 'wip' }] },
      items: [],
    };
    const adapter = new LocalStorageKanbanAdapter('mkb-reorder', seedR);
    const board = await loadBoard(adapter);
    board.execute({ type: 'moveGroup', axis: 'columns', groupId: 'wip', index: 0 });
    await flush();

    const reloaded = await new LocalStorageKanbanAdapter('mkb-reorder', seedR).load();
    const board2 = await loadBoard(new LocalStorageKanbanAdapter('mkb-reorder', seedR));
    expect(board2.columns().map((g) => g.id)).toEqual(['wip', 'todo', 'done']);
    // a ordem foi gravada na própria config (eixo estático reordenado)
    const groups = (reloaded.columns as { groups: { id: string }[] }).groups;
    expect(groups.map((g) => g.id)).toEqual(['wip', 'todo', 'done']);
  });
});

describe('entries via bindAdapter', () => {
  const seedE: BoardConfig = {
    columns: ['a'],
    items: [
      { id: 'c1', column: 'a', tarefas: [{ id: 't1', done: false }, { id: 't2', done: false }] },
      { id: 'c2', column: 'a', tarefas: [] },
    ],
  };

  it('persiste move-entry e update-entry; rollback restaura', async () => {
    const persisted: string[] = [];
    const adapter = new MemoryKanbanAdapter(seedE, {
      failOn: (c) => c.type === 'move-entry',
    });
    const spy = adapter.persist.bind(adapter);
    vi.spyOn(adapter, 'persist').mockImplementation((change: KanbanChange) => {
      persisted.push(change.type);
      return spy(change);
    });
    const board = await loadBoard(adapter);

    // update-entry (check) persiste
    board.execute({
      type: 'updateEntry', cardId: 'c1', field: 'tarefas', entryId: 't1', changes: { done: true },
    });
    await flush();
    expect(persisted).toEqual(['update-entry']);

    // move-entry cross-card é rejeitado → rollback devolve à origem/posição
    board.execute({
      type: 'moveEntry', cardId: 'c1', field: 'tarefas', entryId: 't1', index: 0, toCardId: 'c2',
    });
    expect(board.entries('c2', 'tarefas')).toHaveLength(1); // otimista
    await flush();
    expect(board.entries('c2', 'tarefas')).toHaveLength(0); // rollback
    expect(board.entries('c1', 'tarefas').map((e) => e.id)).toEqual(['t1', 't2']);
  });

  it('tempo real: update-entry remoto aplica sem re-persistir', async () => {
    const adapter = new MemoryKanbanAdapter(seedE);
    const persisted: string[] = [];
    vi.spyOn(adapter, 'persist').mockImplementation((c) => {
      persisted.push(c.type);
      return Promise.resolve();
    });
    const board = await loadBoard(adapter);
    adapter.emitRemote({
      type: 'update-entry',
      op: 'update',
      cardId: 'c1',
      field: 'tarefas',
      entry: { id: 't2', done: true },
      changes: { done: true },
      items: [],
    });
    await flush();
    expect(board.entries('c1', 'tarefas')[1]?.['done']).toBe(true);
    expect(persisted).toHaveLength(0);
  });
});

describe('reorder de grupos via bindAdapter', () => {
  const seedR: BoardConfig = {
    columns: { reorderable: true, groups: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] },
    items: [],
  };

  it('persiste move-group e faz rollback à posição original se rejeitado', async () => {
    const adapter = new MemoryKanbanAdapter(seedR, {
      failOn: (c) => c.type === 'move-group',
    });
    const errors: string[] = [];
    const board = await loadBoard(adapter, {
      onPersistError: (_e, c) => errors.push(c.type),
    });
    board.execute({ type: 'moveGroup', axis: 'columns', groupId: 'a', index: 2 });
    expect(board.columns().map((g) => g.id)).toEqual(['b', 'c', 'a']); // otimista
    await flush();
    expect(errors).toEqual(['move-group']);
    expect(board.columns().map((g) => g.id)).toEqual(['a', 'b', 'c']); // rollback
  });

  it('tempo real: move-group remoto reordena sem re-persistir', async () => {
    const adapter = new MemoryKanbanAdapter(seedR);
    const persisted: string[] = [];
    vi.spyOn(adapter, 'persist').mockImplementation((c) => {
      persisted.push(c.type);
      return Promise.resolve();
    });
    const board = await loadBoard(adapter);
    adapter.emitRemote({
      type: 'move-group',
      axis: 'columns',
      groupId: 'c',
      from: 2,
      to: 0,
      order: ['c', 'a', 'b'],
      items: [],
    });
    await flush();
    expect(board.columns().map((g) => g.id)).toEqual(['c', 'a', 'b']);
    expect(persisted).toHaveLength(0);
  });
});

describe('RestKanbanAdapter (esqueleto)', () => {
  it('GET no load, POST do change no persist, erro em HTTP != ok', async () => {
    const calls: Array<{ url: string; method?: string; body?: unknown }> = [];
    const fetchImpl = ((url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method, body: init?.body && JSON.parse(init.body as string) });
      const ok = !url.includes('falha');
      return Promise.resolve({
        ok,
        status: ok ? 200 : 500,
        json: () => Promise.resolve(seed),
      } as Response);
    }) as typeof fetch;

    const adapter = new RestKanbanAdapter({
      loadUrl: '/api/board',
      persistUrl: '/api/board/changes',
      headers: { Authorization: 'Bearer x' },
      fetchImpl,
    });
    const config = await adapter.load();
    expect(config.columns).toEqual(['todo', 'done']);
    await adapter.persist({ type: 'remove', item: { id: 'a' }, items: [] });
    expect(calls.map((c) => [c.url, c.method])).toEqual([
      ['/api/board', 'GET'],
      ['/api/board/changes', 'POST'],
    ]);
    expect((calls[1]?.body as { type: string }).type).toBe('remove');

    const failing = new RestKanbanAdapter({
      loadUrl: '/api/falha',
      persistUrl: '/api/falha',
      fetchImpl,
    });
    await expect(failing.load()).rejects.toThrow('HTTP 500');
  });
});
