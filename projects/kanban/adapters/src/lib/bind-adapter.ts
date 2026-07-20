import {
  createBoard,
  CreateBoardOptions,
  KanbanBoard,
  KanbanCommand,
} from '@mosaicoo/kanban/core';

import { KanbanChange, KanbanDataAdapter } from './data-adapter';

export interface BindAdapterOptions {
  /** Desfazer localmente a mudança cujo persist foi rejeitado (default true). */
  rollbackOnError?: boolean;
  /** Notificação de falha de persistência (toast/log do host). */
  onPersistError?(error: unknown, change: KanbanChange): void;
}

/**
 * Liga um board a um adapter (docs/01 §7):
 *
 * - FLUXO OTIMISTA: cada after:* vira um KanbanChange e entra numa FILA
 *   sequencial de persist (ordem garantida); rejeição → rollback automático
 *   via applyRemote (fora do histórico de undo) + onPersistError.
 * - TEMPO REAL: se o adapter tem connect(), eventos remotos entram como
 *   applyRemote — não disparam persist (sem eco), não entram no undo local
 *   e não passam por regras/permissões (last-write-wins, o evento já
 *   aconteceu na origem).
 *
 * Retorna a função que desliga tudo (chamar antes de board.destroy()).
 */
export function bindAdapter(
  board: KanbanBoard,
  adapter: KanbanDataAdapter,
  options: BindAdapterOptions = {},
): () => void {
  /** true enquanto aplicamos rollback/remoto: os after:* desse trecho são
   * nossos, não do usuário — não devem voltar ao adapter. */
  let applying = false;
  let queue: Promise<void> = Promise.resolve();

  const applySilently = (command: KanbanCommand): void => {
    applying = true;
    try {
      board.applyRemote(command);
    } finally {
      applying = false;
    }
  };

  const rollback = (change: KanbanChange): void => {
    switch (change.type) {
      case 'move':
        applySilently({
          type: 'moveItem',
          itemId: change.item.id,
          to: { column: change.from.column, lane: change.from.lane },
        });
        break;
      case 'add':
        applySilently({ type: 'removeItem', itemId: change.item.id });
        break;
      case 'update': {
        const previousValues: Record<string, unknown> = {};
        for (const key of Object.keys(change.changes)) {
          previousValues[key] = change.previous[key];
        }
        applySilently({
          type: 'updateItem',
          itemId: change.item.id,
          changes: previousValues,
        });
        break;
      }
      case 'remove':
        applySilently({ type: 'addItem', item: change.item });
        break;
      case 'move-group':
        applySilently({
          type: 'moveGroup',
          axis: change.axis,
          groupId: change.groupId,
          index: change.from, // reverte para a posição original
        });
        break;
      case 'move-entry':
        applySilently({
          type: 'moveEntry',
          cardId: change.to.cardId,
          field: change.to.field,
          entryId: change.entry.id,
          index: change.from.index,
          toCardId: change.from.cardId,
          toField: change.from.field,
        });
        break;
      case 'update-entry':
        if (change.op === 'add') {
          applySilently({
            type: 'removeEntry',
            cardId: change.cardId,
            field: change.field,
            entryId: change.entry.id,
          });
        } else if (change.op === 'remove') {
          applySilently({
            type: 'addEntry',
            cardId: change.cardId,
            field: change.field,
            entry: change.entry,
          });
        } else {
          const previousValues: Record<string, unknown> = {};
          for (const key of Object.keys(change.changes ?? {})) {
            previousValues[key] = change.previous?.[key];
          }
          applySilently({
            type: 'updateEntry',
            cardId: change.cardId,
            field: change.field,
            entryId: change.entry.id,
            changes: previousValues,
          });
        }
        break;
    }
  };

  const persist = (change: KanbanChange): void => {
    if (applying) return;
    queue = queue
      .then(() => adapter.persist(change))
      .catch((error) => {
        if (options.rollbackOnError !== false) rollback(change);
        options.onPersistError?.(error, change);
      });
  };

  const snapshot = () => board.state.items;
  const offs = [
    board.on('after:move', (ev) =>
      persist({ type: 'move', item: ev.item, from: ev.from, to: ev.to, items: snapshot() }),
    ),
    board.on('after:add', (ev) =>
      persist({ type: 'add', item: ev.item, items: snapshot() }),
    ),
    board.on('after:update', (ev) =>
      persist({
        type: 'update',
        item: ev.item,
        previous: ev.previous,
        changes: ev.changes,
        items: snapshot(),
      }),
    ),
    board.on('after:remove', (ev) =>
      persist({ type: 'remove', item: ev.item, items: snapshot() }),
    ),
    board.on('after:group-move', (ev) =>
      persist({
        type: 'move-group',
        axis: ev.axis,
        groupId: ev.groupId,
        from: ev.from,
        to: ev.to,
        order: ev.order,
        items: snapshot(),
      }),
    ),
    board.on('after:entry-move', (ev) =>
      persist({
        type: 'move-entry',
        entry: ev.entry,
        from: ev.from,
        to: ev.to,
        items: snapshot(),
      }),
    ),
    board.on('after:entry-update', (ev) =>
      persist({
        type: 'update-entry',
        op: ev.op,
        cardId: ev.cardId,
        field: ev.field,
        entry: ev.entry,
        previous: ev.previous,
        changes: ev.changes,
        items: snapshot(),
      }),
    ),
  ];

  const offConnect = adapter.connect?.((change) => {
    switch (change.type) {
      case 'move':
        applySilently({
          type: 'moveItem',
          itemId: change.item.id,
          to: { column: change.to.column, lane: change.to.lane },
        });
        break;
      case 'add':
        applySilently({ type: 'addItem', item: change.item });
        break;
      case 'update':
        applySilently({
          type: 'updateItem',
          itemId: change.item.id,
          changes: change.changes,
        });
        break;
      case 'remove':
        applySilently({ type: 'removeItem', itemId: change.item.id });
        break;
      case 'move-group':
        applySilently({
          type: 'moveGroup',
          axis: change.axis,
          groupId: change.groupId,
          index: change.to,
        });
        break;
      case 'move-entry':
        applySilently({
          type: 'moveEntry',
          cardId: change.from.cardId,
          field: change.from.field,
          entryId: change.entry.id,
          index: change.to.index,
          toCardId: change.to.cardId,
          toField: change.to.field,
        });
        break;
      case 'update-entry':
        if (change.op === 'add') {
          applySilently({
            type: 'addEntry',
            cardId: change.cardId,
            field: change.field,
            entry: change.entry,
          });
        } else if (change.op === 'remove') {
          applySilently({
            type: 'removeEntry',
            cardId: change.cardId,
            field: change.field,
            entryId: change.entry.id,
          });
        } else {
          applySilently({
            type: 'updateEntry',
            cardId: change.cardId,
            field: change.field,
            entryId: change.entry.id,
            changes: change.changes ?? {},
          });
        }
        break;
    }
  });

  return () => {
    offs.forEach((off) => off());
    offConnect?.();
  };
}

/**
 * Caminho feliz: carrega a config do adapter, cria o board (validação do
 * createBoard incluída) e já liga a persistência/tempo real.
 */
export async function loadBoard(
  adapter: KanbanDataAdapter,
  options: CreateBoardOptions & BindAdapterOptions = {},
): Promise<KanbanBoard> {
  const config = await adapter.load();
  const board = createBoard(config, { registry: options.registry, host: options.host });
  bindAdapter(board, adapter, options);
  return board;
}
