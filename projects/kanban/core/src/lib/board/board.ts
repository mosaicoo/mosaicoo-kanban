import { cancelable, Emitter } from '../events/emitter';
import { KanbanCardConfig } from '../model/card';
import { NormalizedAxis, normalizeConfig } from '../model/normalize';
import {
  AddEventData,
  BoardConfig,
  BoardState,
  CellRef,
  CommandResult,
  EntryMoveContext,
  EntryMoveEventData,
  EntryRef,
  EntryUpdateEventData,
  GroupMoveEventData,
  KanbanAxis,
  KanbanCommand,
  KanbanEntry,
  KanbanEntryRuleFn,
  KanbanEvents,
  KanbanGroup,
  KanbanGroupDef,
  KanbanHostContext,
  KanbanItem,
  KanbanItemPredicate,
  MoveEventData,
  MoveRuleContext,
  MoveTarget,
  RemoveEventData,
  UpdateEventData,
} from '../model/types';
import { validateConfig } from '../model/validate';
import { KanbanRegistry } from '../registry/registry';
import { BoardStore, freezeItem } from '../state/store';
import { entriesOf, findEntry, insertEntry } from './entries';
import { evaluateMove, MOVE_REASONS } from './rules';

/**
 * Normaliza texto para BUSCA: sem caixa e SEM ACENTO. Em pt-BR quem procura
 * não digita diacrítico ("vinicius" tem de achar "Vinícius"), então os DOIS
 * lados da comparação passam por aqui. `String.prototype.normalize` é ES6
 * nativo — o core segue com ZERO dependências.
 */
function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export interface CreateBoardOptions {
  /** Registro de código nomeado (regras, predicados de filtro). Sem ele, o
   * board cria um registro próprio vazio. */
  registry?: KanbanRegistry;
  /** Contexto do host: permissões (can) e locale — docs/01 §8. */
  host?: KanbanHostContext;
}

/** Comando interno de histórico (não faz parte da API pública). */
type HistoryCmd =
  | KanbanCommand
  | { type: 'insertItem'; item: KanbanItem; globalIndex: number };

interface HistoryEntry {
  undo: HistoryCmd;
  redo: HistoryCmd;
}

interface ApplyOptions {
  /** Registrar no histórico de undo (false em undo/redo). */
  record: boolean;
  /** Disparar before:* cancelável (false em undo/redo — não são vetáveis). */
  cancelable: boolean;
  /** Aplicar readOnly + regras + host.can (false em applyRemote: o evento já
   * aconteceu na origem; só a estrutura é validada). */
  enforce: boolean;
}

const DO = { record: true, cancelable: true, enforce: true } as const;
const REDO = { record: false, cancelable: false, enforce: true } as const;
const REMOTE = { record: false, cancelable: false, enforce: false } as const;
const MAX_HISTORY = 100;

const str = (v: unknown): string | undefined =>
  v === undefined || v === null ? undefined : String(v);

/**
 * O board headless: estado imutável + comandos + regras + eventos + undo/redo.
 * Instâncias são totalmente isoladas entre si (docs/01 §8) e nada aqui toca
 * DOM, Angular ou persistência — a UI e os adapters consomem esta API.
 */
export class KanbanBoard {
  private readonly columnsAxis: NormalizedAxis;
  private readonly lanesAxis: NormalizedAxis | null;
  private readonly config: BoardConfig;
  private readonly store: BoardStore;
  private readonly emitter = new Emitter<KanbanEvents>();
  private readonly host: KanbanHostContext;
  readonly registry: KanbanRegistry;

  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  private destroyed = false;

  constructor(config: BoardConfig, options: CreateBoardOptions = {}) {
    this.config = config;
    const normalized = normalizeConfig(config);
    this.columnsAxis = normalized.columns;
    this.lanesAxis = normalized.lanes;
    this.registry = options.registry ?? new KanbanRegistry();
    this.host = options.host ?? {};
    this.store = new BoardStore({
      items: config.items ?? [],
      filters: config.filters ?? [],
      readOnly: config.readOnly ?? false,
      columnOrder: this.columnsAxis.isStatic
        ? this.columnsAxis.groups.map((g) => g.id)
        : [],
      laneOrder:
        this.lanesAxis?.isStatic === true
          ? this.lanesAxis.groups.map((g) => g.id)
          : [],
    });
    this.store.subscribe((state) => this.emitter.emit('change', state));
  }

  // ---- Estado e eventos ----------------------------------------------------

  get state(): BoardState {
    return this.store.state;
  }

  /** Modelo declarativo do cartão (docs/01 §4); undefined = cartão default. */
  get cardConfig(): KanbanCardConfig | undefined {
    return this.config.card;
  }

  /** Locale fornecido pelo host — usado por formatadores de data/número. */
  get locale(): string | undefined {
    return this.host.locale;
  }

  subscribe(listener: (state: BoardState) => void): () => void {
    return this.store.subscribe(listener);
  }

  on<K extends keyof KanbanEvents>(
    event: K,
    handler: (payload: KanbanEvents[K]) => void,
  ): () => void {
    return this.emitter.on(event, handler);
  }

  // ---- Comandos --------------------------------------------------------------

  execute(command: KanbanCommand): CommandResult {
    if (this.destroyed) return fail(MOVE_REASONS.destroyed);
    switch (command.type) {
      case 'moveItem':
        return this.applyMove(command.itemId, command.to, DO);
      case 'addItem':
        return this.applyAdd(command.item, command.to, DO);
      case 'updateItem':
        return this.applyUpdate(command.itemId, command.changes, DO);
      case 'removeItem':
        return this.applyRemove(command.itemId, DO);
      case 'moveGroup':
        return this.applyMoveGroup(command.axis, command.groupId, command.index, DO);
      case 'moveEntry':
        return this.applyEntryMove(command, DO);
      case 'addEntry':
        return this.applyAddEntry(command, DO);
      case 'updateEntry':
        return this.applyUpdateEntry(command, DO);
      case 'removeEntry':
        return this.applyRemoveEntry(command, DO);
      case 'setFilters':
        this.store.set({ filters: Object.freeze([...command.filters]) });
        return ok();
      case 'setSelection': {
        const valid = new Set(this.state.items.map((i) => i.id));
        const selection = [...new Set(command.itemIds)].filter((id) => valid.has(id));
        this.store.set({ selection });
        return ok();
      }
      case 'setReadOnly':
        this.store.set({ readOnly: command.readOnly });
        return ok();
    }
  }

  /**
   * Aplica um comando de DADOS vindo de FORA (tempo real / rollback do
   * adapter): não entra no histórico de undo, não dispara before:* e NÃO
   * passa por readOnly/regras/permissões — o evento já aconteceu na origem
   * (last-write-wins). A estrutura ainda é validada (item/grupo existem).
   */
  applyRemote(command: KanbanCommand): CommandResult {
    if (this.destroyed) return fail(MOVE_REASONS.destroyed);
    switch (command.type) {
      case 'moveItem':
        return this.applyMove(command.itemId, command.to, REMOTE);
      case 'addItem':
        return this.applyAdd(command.item, command.to, REMOTE);
      case 'updateItem':
        return this.applyUpdate(command.itemId, command.changes, REMOTE);
      case 'removeItem':
        return this.applyRemove(command.itemId, REMOTE);
      case 'moveGroup':
        return this.applyMoveGroup(command.axis, command.groupId, command.index, REMOTE);
      case 'moveEntry':
        return this.applyEntryMove(command, REMOTE);
      case 'addEntry':
        return this.applyAddEntry(command, REMOTE);
      case 'updateEntry':
        return this.applyUpdateEntry(command, REMOTE);
      case 'removeEntry':
        return this.applyRemoveEntry(command, REMOTE);
      default:
        return fail('unsupported-remote-command');
    }
  }

  // ---- Undo / redo -----------------------------------------------------------

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** Desfaz o último comando de DADOS. Regras são revalidadas (o mundo pode
   * ter mudado); before:* não dispara — undo não é vetável, mas é auditável
   * pelos after:*. */
  undo(): CommandResult {
    if (this.destroyed) return fail(MOVE_REASONS.destroyed);
    const entry = this.undoStack.pop();
    if (!entry) return fail('nothing-to-undo');
    const result = this.applyHistoryCmd(entry.undo);
    if (result.ok) this.redoStack.push(entry);
    else this.undoStack.push(entry);
    return result;
  }

  redo(): CommandResult {
    if (this.destroyed) return fail(MOVE_REASONS.destroyed);
    const entry = this.redoStack.pop();
    if (!entry) return fail('nothing-to-redo');
    const result = this.applyHistoryCmd(entry.redo);
    if (result.ok) this.undoStack.push(entry);
    else this.redoStack.push(entry);
    return result;
  }

  private applyHistoryCmd(cmd: HistoryCmd): CommandResult {
    switch (cmd.type) {
      case 'moveItem':
        return this.applyMove(cmd.itemId, cmd.to, REDO);
      case 'addItem':
        return this.applyAdd(cmd.item, cmd.to, REDO);
      case 'updateItem':
        return this.applyUpdate(cmd.itemId, cmd.changes, REDO);
      case 'removeItem':
        return this.applyRemove(cmd.itemId, REDO);
      case 'moveGroup':
        return this.applyMoveGroup(cmd.axis, cmd.groupId, cmd.index, REDO);
      case 'moveEntry':
        return this.applyEntryMove(cmd, REDO);
      case 'addEntry':
        return this.applyAddEntry(cmd, REDO);
      case 'updateEntry':
        return this.applyUpdateEntry(cmd, REDO);
      case 'removeEntry':
        return this.applyRemoveEntry(cmd, REDO);
      case 'insertItem': {
        const items = [...this.state.items];
        items.splice(Math.min(cmd.globalIndex, items.length), 0, freezeItem(cmd.item));
        this.store.set({ items });
        this.emitter.emit('after:add', { item: cmd.item });
        return ok();
      }
      default:
        return fail('unsupported-history-command');
    }
  }

  // ---- Queries ---------------------------------------------------------------

  /** Grupos resolvidos do eixo de colunas (estático ou derivado), com contagem. */
  columns(): KanbanGroup[] {
    return this.resolveGroups(this.columnsAxis);
  }

  /** Grupos do eixo de lanes; null quando o board não tem lanes. */
  lanes(): KanbanGroup[] | null {
    return this.lanesAxis ? this.resolveGroups(this.lanesAxis) : null;
  }

  /** Itens da célula (ordem manual ou `sort` da config). NÃO aplica filtros. */
  itemsIn(columnId: string, laneId?: string): KanbanItem[] {
    const items = this.state.items.filter((item) =>
      this.inCell(item, columnId, laneId),
    );
    return this.applySort(items);
  }

  /** Como itemsIn, mas só os itens visíveis pelos filtros ativos. */
  visibleItemsIn(columnId: string, laneId?: string): KanbanItem[] {
    return this.itemsIn(columnId, laneId).filter((item) => this.isVisible(item));
  }

  isVisible(item: KanbanItem): boolean {
    return this.state.filters.every((filter) => {
      if ('equals' in filter) return item[filter.field] === filter.equals;
      if ('oneOf' in filter) return filter.oneOf.includes(item[filter.field]);
      if ('text' in filter) {
        const needle = normalizeSearch(filter.text);
        const fields = filter.fields ?? Object.keys(item);
        return fields.some((f) => normalizeSearch(String(item[f] ?? '')).includes(needle));
      }
      // filtro por predicado nomeado; nome não registrado NÃO filtra
      const predicate = this.registry.get<KanbanItemPredicate>(filter.rule);
      return predicate ? predicate(item) : true;
    });
  }

  getItem(id: string): KanbanItem | undefined {
    return this.state.items.find((item) => item.id === id);
  }

  find(predicate: KanbanItemPredicate): KanbanItem[] {
    return this.state.items.filter(predicate);
  }

  /**
   * Dry-run do moveItem: roda EXATAMENTE a mesma cadeia de regras do commit
   * (preview == commit). Não dispara eventos nem altera estado — é o que a UI
   * usa para indicar drop válido/inválido durante o arrasto.
   */
  canMove(itemId: string, to: MoveTarget): CommandResult {
    if (this.destroyed) return fail(MOVE_REASONS.destroyed);
    return this.validateMove(itemId, to).result;
  }

  destroy(): void {
    this.destroyed = true;
    this.emitter.clear();
    this.store.clear();
    this.undoStack = [];
    this.redoStack = [];
  }

  // ---- Movimento ---------------------------------------------------------------

  private validateMove(
    itemId: string,
    to: MoveTarget,
    enforce = true,
  ): { result: CommandResult; item?: KanbanItem; from?: CellRef; target?: CellRef } {
    const item = this.getItem(itemId);
    if (!item) return { result: fail(MOVE_REASONS.notFound) };
    if (enforce && this.state.readOnly) return { result: fail(MOVE_REASONS.readOnly) };
    if (enforce && this.host.can?.('move', item) === false) {
      return { result: fail(MOVE_REASONS.forbidden) };
    }

    const from = this.cellOf(item);
    const target: CellRef = {
      column: to.column ?? from.column,
      lane: this.lanesAxis ? (to.lane ?? from.lane) : undefined,
    };
    if (!this.lanesAxis && to.lane !== undefined) {
      return { result: fail(MOVE_REASONS.unknownGroup) };
    }
    if (target.column === undefined) return { result: fail(MOVE_REASONS.unknownGroup) };
    if (!this.groupExists(this.columnsAxis, target.column)) {
      return { result: fail(MOVE_REASONS.unknownGroup) };
    }
    if (
      this.lanesAxis &&
      target.lane !== undefined &&
      !this.groupExists(this.lanesAxis, target.lane)
    ) {
      return { result: fail(MOVE_REASONS.unknownGroup) };
    }

    if (!enforce) return { result: ok(), item, from, target };

    const ctx: MoveRuleContext = {
      item,
      from,
      to: target,
      targetCount: this.countInCell(target, item.id),
      state: this.state,
    };
    const verdict = evaluateMove({
      ctx,
      fromColumnGroup: this.groupDef(this.columnsAxis, from.column),
      toColumnGroup: this.groupDef(this.columnsAxis, target.column),
      fromLaneGroup: this.lanesAxis ? this.groupDef(this.lanesAxis, from.lane) : undefined,
      toLaneGroup: this.lanesAxis ? this.groupDef(this.lanesAxis, target.lane) : undefined,
      targetColumnCount: this.countInColumn(target.column, item.id),
      targetLaneCount: this.lanesAxis ? this.countInLane(target.lane, item.id) : 0,
      transitions: this.config.rules?.transitions,
      ruleNames: this.config.rules?.rules,
      registry: this.registry,
    });
    if (verdict !== true) return { result: fail(verdict) };
    return { result: ok(), item, from, target };
  }

  /**
   * Nota: mover grava o ID DO GRUPO (string) no campo do eixo — um campo
   * numérico agrupado dinamicamente passa a string após um movimento.
   */
  private applyMove(itemId: string, to: MoveTarget, opts: ApplyOptions): CommandResult {
    const { result, item, from, target } = this.validateMove(itemId, to, opts.enforce);
    if (!result.ok || !item || !from || !target) return result;

    const data: MoveEventData = { item, from, to: target, index: to.index };
    if (opts.cancelable) {
      const ev = cancelable(data);
      this.emitter.emit('before:move', ev);
      if (ev.canceled) return fail(ev.reason ?? MOVE_REASONS.canceled);
    }

    const fromIndex = this.indexInCell(item);
    const moved = freezeItem({
      ...item,
      [this.columnsAxis.field]: target.column,
      ...(this.lanesAxis ? { [this.lanesAxis.field]: target.lane } : {}),
    });
    const without = this.state.items.filter((i) => i.id !== item.id);
    const items = this.placeInCell(without, moved, to.index);

    // no-op (mesma célula, mesma posição): não emite nem entra no histórico
    if (items.every((it, i) => it.id === this.state.items[i]?.id) && sameCell(from, target)) {
      return ok();
    }

    this.store.set({ items });
    if (opts.record) {
      this.pushHistory({
        undo: {
          type: 'moveItem',
          itemId,
          to: { column: from.column, lane: from.lane, index: fromIndex },
        },
        redo: { type: 'moveItem', itemId, to },
      });
    }
    this.emitter.emit('after:move', { ...data, item: moved });
    return ok();
  }

  // ---- Demais comandos de dados ---------------------------------------------

  private applyAdd(
    item: KanbanItem,
    to: MoveTarget | undefined,
    opts: ApplyOptions,
  ): CommandResult {
    if (opts.enforce && this.state.readOnly) return fail(MOVE_REASONS.readOnly);
    if (typeof item.id !== 'string' || item.id === '') return fail('invalid-item');
    if (this.getItem(item.id)) return fail('duplicate-id');
    if (opts.enforce && this.host.can?.('add', item) === false) {
      return fail(MOVE_REASONS.forbidden);
    }

    let candidate: KanbanItem = { ...item };
    if (to?.column !== undefined) {
      candidate = { ...candidate, [this.columnsAxis.field]: to.column };
    }
    if (this.lanesAxis && to?.lane !== undefined) {
      candidate = { ...candidate, [this.lanesAxis.field]: to.lane };
    }
    const cell = this.cellOf(candidate);
    if (cell.column !== undefined) {
      if (!this.groupExists(this.columnsAxis, cell.column)) {
        return fail(MOVE_REASONS.unknownGroup);
      }
      const group = this.groupDef(this.columnsAxis, cell.column);
      if (opts.enforce && group?.locked) return fail(MOVE_REASONS.locked);
      if (
        opts.enforce &&
        group?.limit !== undefined &&
        this.countInColumn(cell.column) >= group.limit
      ) {
        return fail(MOVE_REASONS.wipLimit);
      }
    }

    const data: AddEventData = { item: candidate };
    if (opts.cancelable) {
      const ev = cancelable(data);
      this.emitter.emit('before:add', ev);
      if (ev.canceled) return fail(ev.reason ?? MOVE_REASONS.canceled);
    }

    const frozen = freezeItem(candidate);
    const items =
      cell.column === undefined
        ? [...this.state.items, frozen]
        : this.placeInCell([...this.state.items], frozen, to?.index);
    this.store.set({ items });
    if (opts.record) {
      this.pushHistory({
        undo: { type: 'removeItem', itemId: frozen.id },
        redo: { type: 'addItem', item: frozen, to },
      });
    }
    this.emitter.emit('after:add', { item: frozen });
    return ok();
  }

  private applyUpdate(
    itemId: string,
    changes: Record<string, unknown>,
    opts: ApplyOptions,
  ): CommandResult {
    if (opts.enforce && this.state.readOnly) return fail(MOVE_REASONS.readOnly);
    const item = this.getItem(itemId);
    if (!item) return fail(MOVE_REASONS.notFound);
    if ('id' in changes && changes['id'] !== itemId) return fail('immutable-id');
    if (opts.enforce && this.host.can?.('update', item) === false) {
      return fail(MOVE_REASONS.forbidden);
    }

    const next = { ...item, ...changes };
    const from = this.cellOf(item);
    const target = this.cellOf(next);

    // mudança de campo de eixo é um MOVIMENTO lógico: passa pelas regras
    if (!sameCell(from, target)) {
      const verdict = this.validateMove(
        itemId,
        { column: target.column, lane: target.lane },
        opts.enforce,
      ).result;
      if (!verdict.ok) return verdict;
    }

    const data: UpdateEventData = { item: next, previous: item, changes };
    if (opts.cancelable) {
      const ev = cancelable(data);
      this.emitter.emit('before:update', ev);
      if (ev.canceled) return fail(ev.reason ?? MOVE_REASONS.canceled);
    }

    const frozen = freezeItem(next);
    let items = this.state.items.map((i) => (i.id === itemId ? frozen : i));
    if (!sameCell(from, target)) {
      items = this.placeInCell(
        items.filter((i) => i.id !== itemId),
        frozen,
        undefined,
      );
    }
    this.store.set({ items });
    if (opts.record) {
      const previousValues: Record<string, unknown> = {};
      for (const key of Object.keys(changes)) previousValues[key] = item[key];
      this.pushHistory({
        undo: { type: 'updateItem', itemId, changes: previousValues },
        redo: { type: 'updateItem', itemId, changes },
      });
    }
    this.emitter.emit('after:update', data);
    return ok();
  }

  private applyRemove(itemId: string, opts: ApplyOptions): CommandResult {
    if (opts.enforce && this.state.readOnly) return fail(MOVE_REASONS.readOnly);
    const item = this.getItem(itemId);
    if (!item) return fail(MOVE_REASONS.notFound);
    if (opts.enforce && this.host.can?.('remove', item) === false) {
      return fail(MOVE_REASONS.forbidden);
    }

    const data: RemoveEventData = { item };
    if (opts.cancelable) {
      const ev = cancelable(data);
      this.emitter.emit('before:remove', ev);
      if (ev.canceled) return fail(ev.reason ?? MOVE_REASONS.canceled);
    }

    const globalIndex = this.state.items.findIndex((i) => i.id === itemId);
    const items = this.state.items.filter((i) => i.id !== itemId);
    const selection = this.state.selection.filter((id) => id !== itemId);
    this.store.set({ items, selection });
    if (opts.record) {
      this.pushHistory({
        undo: { type: 'insertItem', item, globalIndex },
        redo: { type: 'removeItem', itemId },
      });
    }
    this.emitter.emit('after:remove', data);
    return ok();
  }

  // ---- Reordenação de grupos (colunas/lanes) --------------------------------

  /** O eixo é reordenável? (estático, opt-in `reorderable`, sem sortGroups). */
  isReorderable(axis: KanbanAxis): boolean {
    const norm = axis === 'columns' ? this.columnsAxis : this.lanesAxis;
    return (
      !!norm && norm.isStatic && norm.reorderable && norm.sortGroups === undefined
    );
  }

  /** Dry-run do moveGroup — mesma cadeia do commit (preview == commit). */
  canMoveGroup(axis: KanbanAxis, groupId: string, index: number): CommandResult {
    if (this.destroyed) return fail(MOVE_REASONS.destroyed);
    return this.validateMoveGroup(axis, groupId, index, true).result;
  }

  private validateMoveGroup(
    axis: KanbanAxis,
    groupId: string,
    _index: number,
    enforce: boolean,
  ): { result: CommandResult; order?: string[]; from?: number } {
    const norm = axis === 'columns' ? this.columnsAxis : this.lanesAxis;
    if (!norm) return { result: fail(MOVE_REASONS.unknownGroup) };
    if (enforce && this.state.readOnly) return { result: fail(MOVE_REASONS.readOnly) };
    if (enforce && !this.isReorderable(axis)) {
      return { result: fail(MOVE_REASONS.notReorderable) };
    }
    const order = [
      ...(axis === 'columns' ? this.state.columnOrder : this.state.laneOrder),
    ];
    const from = order.indexOf(groupId);
    if (from === -1) return { result: fail(MOVE_REASONS.unknownGroup) };
    return { result: ok(), order, from };
  }

  private applyMoveGroup(
    axis: KanbanAxis,
    groupId: string,
    index: number,
    opts: ApplyOptions,
  ): CommandResult {
    const { result, order, from } = this.validateMoveGroup(
      axis,
      groupId,
      index,
      opts.enforce,
    );
    if (!result.ok || !order || from === undefined) return result;

    const to = Math.max(0, Math.min(index, order.length - 1));
    if (to === from) return ok(); // no-op

    order.splice(from, 1);
    order.splice(to, 0, groupId);

    const data: GroupMoveEventData = { axis, groupId, from, to, order };
    if (opts.cancelable) {
      const ev = cancelable(data);
      this.emitter.emit('before:group-move', ev);
      if (ev.canceled) return fail(ev.reason ?? MOVE_REASONS.canceled);
    }

    this.store.set(
      axis === 'columns' ? { columnOrder: order } : { laneOrder: order },
    );
    if (opts.record) {
      this.pushHistory({
        undo: { type: 'moveGroup', axis, groupId, index: from },
        redo: { type: 'moveGroup', axis, groupId, index: to },
      });
    }
    this.emitter.emit('after:group-move', data);
    return ok();
  }

  // ---- Entries (itens internos de card) — docs/02 §7 -------------------------

  /** Entries de um campo do card ([] quando ausente/malformado). */
  entries(cardId: string, field: string): KanbanEntry[] {
    const card = this.getItem(cardId);
    return card ? entriesOf(card, field) : [];
  }

  /** Dry-run do moveEntry — mesma cadeia do commit (preview == commit). */
  canMoveEntry(
    cmd: Omit<Extract<KanbanCommand, { type: 'moveEntry' }>, 'type'>,
  ): CommandResult {
    if (this.destroyed) return fail(MOVE_REASONS.destroyed);
    return this.validateEntryMove(cmd, true).result;
  }

  private validateEntryMove(
    cmd: Omit<Extract<KanbanCommand, { type: 'moveEntry' }>, 'type'>,
    enforce: boolean,
  ): {
    result: CommandResult;
    entry?: KanbanEntry;
    fromCard?: KanbanItem;
    toCard?: KanbanItem;
    from?: EntryRef;
    to?: EntryRef;
  } {
    const fromCard = this.getItem(cmd.cardId);
    if (!fromCard) return { result: fail(MOVE_REASONS.notFound) };
    const found = findEntry(fromCard, cmd.field, cmd.entryId);
    if (!found) return { result: fail('entry-not-found') };
    const toCard = this.getItem(cmd.toCardId ?? cmd.cardId);
    if (!toCard) return { result: fail(MOVE_REASONS.notFound) };
    const toField = cmd.toField ?? cmd.field;

    if (enforce && this.state.readOnly) return { result: fail(MOVE_REASONS.readOnly) };
    if (
      enforce &&
      (this.host.can?.('entry-move', fromCard) === false ||
        this.host.can?.('entry-move', toCard) === false)
    ) {
      return { result: fail(MOVE_REASONS.forbidden) };
    }

    const crossList = toCard.id !== fromCard.id || toField !== cmd.field;
    if (crossList && findEntry(toCard, toField, cmd.entryId)) {
      return { result: fail('duplicate-entry') };
    }

    const targetList = crossList
      ? entriesOf(toCard, toField)
      : entriesOf(fromCard, cmd.field).filter((e) => e.id !== cmd.entryId);
    const to: EntryRef = {
      cardId: toCard.id,
      field: toField,
      index: Math.max(0, Math.min(cmd.index, targetList.length)),
    };
    const from: EntryRef = { cardId: fromCard.id, field: cmd.field, index: found.index };

    if (enforce) {
      const ctx: EntryMoveContext = {
        entry: found.entry,
        fromCard,
        toCard,
        from,
        to,
        targetCount: targetList.length,
        state: this.state,
      };
      for (const name of this.config.rules?.entryRules ?? []) {
        const rule = this.registry.get<KanbanEntryRuleFn>(name);
        if (!rule) return { result: fail(`regra não registrada: ${name}`) };
        const verdict = rule(ctx);
        if (verdict !== true) return { result: fail(verdict) };
      }
    }

    return { result: ok(), entry: found.entry, fromCard, toCard, from, to };
  }

  private applyEntryMove(
    cmd: Omit<Extract<KanbanCommand, { type: 'moveEntry' }>, 'type'>,
    opts: ApplyOptions,
  ): CommandResult {
    const { result, entry, fromCard, toCard, from, to } = this.validateEntryMove(
      cmd,
      opts.enforce,
    );
    if (!result.ok || !entry || !fromCard || !toCard || !from || !to) return result;

    const sameList = from.cardId === to.cardId && from.field === to.field;
    if (sameList && from.index === to.index) return ok(); // no-op

    const data: EntryMoveEventData = { entry, from, to };
    if (opts.cancelable) {
      const ev = cancelable(data);
      this.emitter.emit('before:entry-move', ev);
      if (ev.canceled) return fail(ev.reason ?? MOVE_REASONS.canceled);
    }

    const sourceWithout = entriesOf(fromCard, from.field).filter((e) => e.id !== entry.id);
    const patches = new Map<string, Record<string, unknown>>();
    if (sameList) {
      patches.set(fromCard.id, { [from.field]: insertEntry(sourceWithout, entry, to.index) });
    } else {
      const inserted = insertEntry(entriesOf(toCard, to.field), entry, to.index);
      if (fromCard.id === toCard.id) {
        // mesmo card, campos diferentes: um patch com os dois campos
        patches.set(fromCard.id, { [from.field]: sourceWithout, [to.field]: inserted });
      } else {
        patches.set(fromCard.id, { [from.field]: sourceWithout });
        patches.set(toCard.id, { [to.field]: inserted });
      }
    }
    this.patchCards(patches);

    if (opts.record) {
      this.pushHistory({
        undo: {
          type: 'moveEntry',
          cardId: to.cardId,
          field: to.field,
          entryId: entry.id,
          index: from.index,
          toCardId: from.cardId,
          toField: from.field,
        },
        redo: { type: 'moveEntry', ...cmd },
      });
    }
    this.emitter.emit('after:entry-move', data);
    return ok();
  }

  private applyAddEntry(
    cmd: Omit<Extract<KanbanCommand, { type: 'addEntry' }>, 'type'>,
    opts: ApplyOptions,
  ): CommandResult {
    const guard = this.entryWriteGuard(cmd.cardId, opts);
    if (!guard.ok) return guard.result;
    const card = guard.card;
    if (typeof cmd.entry.id !== 'string' || cmd.entry.id === '') return fail('invalid-entry');
    if (findEntry(card, cmd.field, cmd.entry.id)) return fail('duplicate-entry');

    const data: EntryUpdateEventData = {
      op: 'add',
      cardId: card.id,
      field: cmd.field,
      entry: cmd.entry,
    };
    if (opts.cancelable) {
      const ev = cancelable(data);
      this.emitter.emit('before:entry-update', ev);
      if (ev.canceled) return fail(ev.reason ?? MOVE_REASONS.canceled);
    }

    const list = insertEntry(entriesOf(card, cmd.field), cmd.entry, cmd.index);
    this.patchCards(new Map([[card.id, { [cmd.field]: list }]]));
    if (opts.record) {
      this.pushHistory({
        undo: { type: 'removeEntry', cardId: card.id, field: cmd.field, entryId: cmd.entry.id },
        redo: { type: 'addEntry', ...cmd },
      });
    }
    this.emitter.emit('after:entry-update', data);
    return ok();
  }

  private applyUpdateEntry(
    cmd: Omit<Extract<KanbanCommand, { type: 'updateEntry' }>, 'type'>,
    opts: ApplyOptions,
  ): CommandResult {
    const guard = this.entryWriteGuard(cmd.cardId, opts);
    if (!guard.ok) return guard.result;
    const card = guard.card;
    const found = findEntry(card, cmd.field, cmd.entryId);
    if (!found) return fail('entry-not-found');
    if ('id' in cmd.changes && cmd.changes['id'] !== cmd.entryId) return fail('immutable-id');

    const next: KanbanEntry = { ...found.entry, ...cmd.changes };
    const data: EntryUpdateEventData = {
      op: 'update',
      cardId: card.id,
      field: cmd.field,
      entry: next,
      previous: found.entry,
      changes: cmd.changes,
    };
    if (opts.cancelable) {
      const ev = cancelable(data);
      this.emitter.emit('before:entry-update', ev);
      if (ev.canceled) return fail(ev.reason ?? MOVE_REASONS.canceled);
    }

    const list = entriesOf(card, cmd.field).map((e) => (e.id === cmd.entryId ? next : e));
    this.patchCards(new Map([[card.id, { [cmd.field]: list }]]));
    if (opts.record) {
      const previousValues: Record<string, unknown> = {};
      for (const key of Object.keys(cmd.changes)) previousValues[key] = found.entry[key];
      this.pushHistory({
        undo: {
          type: 'updateEntry',
          cardId: card.id,
          field: cmd.field,
          entryId: cmd.entryId,
          changes: previousValues,
        },
        redo: { type: 'updateEntry', ...cmd },
      });
    }
    this.emitter.emit('after:entry-update', data);
    return ok();
  }

  private applyRemoveEntry(
    cmd: Omit<Extract<KanbanCommand, { type: 'removeEntry' }>, 'type'>,
    opts: ApplyOptions,
  ): CommandResult {
    const guard = this.entryWriteGuard(cmd.cardId, opts);
    if (!guard.ok) return guard.result;
    const card = guard.card;
    const found = findEntry(card, cmd.field, cmd.entryId);
    if (!found) return fail('entry-not-found');

    const data: EntryUpdateEventData = {
      op: 'remove',
      cardId: card.id,
      field: cmd.field,
      entry: found.entry,
    };
    if (opts.cancelable) {
      const ev = cancelable(data);
      this.emitter.emit('before:entry-update', ev);
      if (ev.canceled) return fail(ev.reason ?? MOVE_REASONS.canceled);
    }

    const list = entriesOf(card, cmd.field).filter((e) => e.id !== cmd.entryId);
    this.patchCards(new Map([[card.id, { [cmd.field]: list }]]));
    if (opts.record) {
      this.pushHistory({
        undo: {
          type: 'addEntry',
          cardId: card.id,
          field: cmd.field,
          entry: found.entry,
          index: found.index,
        },
        redo: { type: 'removeEntry', ...cmd },
      });
    }
    this.emitter.emit('after:entry-update', data);
    return ok();
  }

  /** Guardas comuns de escrita de entry (card existe, readOnly, permissão). */
  private entryWriteGuard(
    cardId: string,
    opts: ApplyOptions,
  ): { ok: true; card: KanbanItem } | { ok: false; result: CommandResult } {
    const card = this.getItem(cardId);
    if (!card) return { ok: false, result: fail(MOVE_REASONS.notFound) };
    if (opts.enforce && this.state.readOnly) {
      return { ok: false, result: fail(MOVE_REASONS.readOnly) };
    }
    if (opts.enforce && this.host.can?.('entry-update', card) === false) {
      return { ok: false, result: fail(MOVE_REASONS.forbidden) };
    }
    return { ok: true, card };
  }

  /** Aplica patches de campos a um ou mais cards num único snapshot. */
  private patchCards(patches: Map<string, Record<string, unknown>>): void {
    const items = this.state.items.map((item) => {
      const patch = patches.get(item.id);
      return patch ? freezeItem({ ...item, ...patch }) : item;
    });
    this.store.set({ items });
  }

  // ---- Infra interna ----------------------------------------------------------

  private pushHistory(entry: HistoryEntry): void {
    this.undoStack.push(entry);
    if (this.undoStack.length > MAX_HISTORY) this.undoStack.shift();
    this.redoStack = [];
  }

  private cellOf(item: KanbanItem): CellRef {
    return {
      column: str(item[this.columnsAxis.field]),
      lane: this.lanesAxis ? str(item[this.lanesAxis.field]) : undefined,
    };
  }

  private inCell(item: KanbanItem, columnId: string, laneId?: string): boolean {
    const cell = this.cellOf(item);
    if (cell.column !== columnId) return false;
    return laneId === undefined || cell.lane === laneId;
  }

  private countInCell(cell: CellRef, excludeId?: string): number {
    return this.state.items.filter(
      (i) => i.id !== excludeId && sameCell(this.cellOf(i), cell),
    ).length;
  }

  private countInColumn(columnId: string | undefined, excludeId?: string): number {
    return this.state.items.filter(
      (i) => i.id !== excludeId && this.cellOf(i).column === columnId,
    ).length;
  }

  private countInLane(laneId: string | undefined, excludeId?: string): number {
    return this.state.items.filter(
      (i) => i.id !== excludeId && this.cellOf(i).lane === laneId,
    ).length;
  }

  /** Posição do item entre os itens da própria célula (ordem manual). */
  private indexInCell(item: KanbanItem): number {
    const cell = this.cellOf(item);
    let index = 0;
    for (const it of this.state.items) {
      if (it.id === item.id) return index;
      if (sameCell(this.cellOf(it), cell)) index++;
    }
    return index;
  }

  /** Insere `item` (já com os campos novos) na posição `index` da sua célula,
   * mapeada para a posição global correspondente. `items` NÃO contém o item. */
  private placeInCell(
    items: KanbanItem[],
    item: KanbanItem,
    index: number | undefined,
  ): KanbanItem[] {
    const cell = this.cellOf(item);
    const positions: number[] = [];
    items.forEach((it, i) => {
      if (sameCell(this.cellOf(it), cell)) positions.push(i);
    });

    let globalIndex: number;
    if (index === undefined || index >= positions.length) {
      globalIndex = positions.length
        ? (positions[positions.length - 1] as number) + 1
        : items.length;
    } else if (index <= 0) {
      globalIndex = positions.length ? (positions[0] as number) : items.length;
    } else {
      globalIndex = positions[index] as number;
    }

    const next = [...items];
    next.splice(globalIndex, 0, item);
    return next;
  }

  private groupExists(axis: NormalizedAxis, id: string): boolean {
    // eixo derivado aceita qualquer valor (o grupo passa a existir ao receber)
    return !axis.isStatic || axis.groups.some((g) => g.id === id);
  }

  private groupDef(axis: NormalizedAxis, id: string | undefined): KanbanGroupDef | undefined {
    return id === undefined ? undefined : axis.groups.find((g) => g.id === id);
  }

  private resolveGroups(axis: NormalizedAxis): KanbanGroup[] {
    let groups: KanbanGroup[];
    if (axis.isStatic) {
      // ordem vem do estado (mutável via moveGroup); grupos novos que não
      // estejam na ordem entram ao final, na ordem declarada.
      const order =
        axis === this.columnsAxis ? this.state.columnOrder : this.state.laneOrder;
      const byId = new Map(axis.groups.map((g) => [g.id, g]));
      const ordered = [
        ...order.filter((id) => byId.has(id)),
        ...axis.groups.map((g) => g.id).filter((id) => !order.includes(id)),
      ];
      groups = ordered.map((id) => ({
        ...(byId.get(id) as KanbanGroupDef),
        count: this.countByField(axis.field, id),
        derived: false,
      }));
    } else {
      const seen = new Map<string, number>();
      for (const item of this.state.items) {
        const value = str(item[axis.field]);
        if (value === undefined) continue;
        seen.set(value, (seen.get(value) ?? 0) + 1);
      }
      groups = [...seen.entries()].map(([id, count]) => ({ id, count, derived: true }));
    }
    if (axis.sortGroups) {
      const dir = axis.sortGroups === 'asc' ? 1 : -1;
      groups = [...groups].sort((a, b) => dir * a.id.localeCompare(b.id));
    }
    return groups;
  }

  private countByField(field: string, groupId: string): number {
    return this.state.items.filter((i) => str(i[field]) === groupId).length;
  }

  private applySort(items: KanbanItem[]): KanbanItem[] {
    const sort = this.config.sort;
    if (!sort) return items;
    const dir = sort.direction === 'desc' ? -1 : 1;
    return [...items].sort((a, b) => dir * compare(a[sort.field], b[sort.field]));
  }
}

// ---- Helpers de módulo (puros) ----------------------------------------------

const ok = (): CommandResult => ({ ok: true });
const fail = (reason: string): CommandResult => ({ ok: false, reason });

const sameCell = (a: CellRef, b: CellRef): boolean =>
  a.column === b.column && a.lane === b.lane;

function compare(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === undefined || a === null) return -1;
  if (b === undefined || b === null) return 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b));
}

/**
 * Cria um board a partir de uma config serializável. Falha RÁPIDO (throw) em
 * config estruturalmente inválida — para validar sem lançar (ex.: config
 * vinda do banco), use validateConfig antes.
 */
export function createBoard(
  config: BoardConfig,
  options: CreateBoardOptions = {},
): KanbanBoard {
  const validation = validateConfig(config);
  if (!validation.valid) {
    const detail = validation.errors
      .map((e) => (e.path ? `${e.path}: ${e.message}` : e.message))
      .join('; ');
    throw new Error(`BoardConfig inválido — ${detail}`);
  }
  return new KanbanBoard(config, options);
}
