/**
 * Modelo do board — TUDO aqui é serializável (JSON): é o que permite editar a
 * configuração numa tela do host e persistir em banco. Código
 * custom (regras, filtros programáticos) entra por NOME, via KanbanRegistry.
 */

import { KanbanCardConfig } from './card';

/** Item do board: registro serializável com `id` obrigatório. Os demais
 * campos são livres — são eles que posicionam o item nos eixos. */
export interface KanbanItem {
  readonly id: string;
  readonly [field: string]: unknown;
}

/**
 * Item INTERNO de um card (checklist ágil, ações de negociação…): registro
 * serializável que vive num ARRAY dentro de um campo do card
 * (`card[field]: KanbanEntry[]`). Como no KanbanItem, os campos são livres —
 * tipo/estado/responsável/prazo/prioridade são vocabulário do DOMÍNIO.
 */
export interface KanbanEntry {
  readonly id: string;
  readonly [field: string]: unknown;
}

/** Endereço de uma entry: card + campo + posição. */
export interface EntryRef {
  cardId: string;
  field: string;
  index: number;
}

/** Definição de um grupo (coluna ou lane) de eixo estático. */
export interface KanbanGroupDef {
  id: string;
  title?: string;
  /** WIP limit: máximo de itens no grupo; mover/adicionar acima disso é rejeitado. */
  limit?: number;
  /** Grupo travado: itens não entram nem saem dele. */
  locked?: boolean;
  /** Metadados livres do host (ícone, cor…) — a lib não interpreta. */
  meta?: Record<string, unknown>;
}

/**
 * Um eixo (colunas ou lanes):
 * - ESTÁTICO: `groups` declarados; o campo `field` do item aponta o grupo.
 * - DERIVADO (agrupamento dinâmico): sem `groups`; os grupos são os valores
 *   distintos de `field` nos itens.
 */
export interface KanbanAxisConfig {
  /** Campo do item que posiciona neste eixo (default: 'column' / 'lane'). */
  field?: string;
  groups?: Array<string | KanbanGroupDef>;
  /** Ordenação dos grupos por id; ausente = ordem declarada/de aparição. */
  sortGroups?: 'asc' | 'desc';
  /** Opt-in: permite reordenar os grupos (comando moveGroup / drag do header).
   * Só vale para eixo ESTÁTICO sem sortGroups. Default false — nenhum host
   * ganha colunas/lanes arrastáveis sem pedir. */
  reorderable?: boolean;
}

/** Açúcar: um array de grupos equivale a um eixo estático com field default. */
export type KanbanAxisInput = Array<string | KanbanGroupDef> | KanbanAxisConfig;

/** Ordenação dos itens dentro da célula; ausente = ordem MANUAL (drag). */
export interface KanbanSortConfig {
  field: string;
  direction?: 'asc' | 'desc';
}

/** Filtros serializáveis; múltiplos filtros = AND. `rule` aponta um predicado
 * de item registrado no registry: (item) => boolean. */
export type KanbanFilter =
  | { field: string; equals: unknown }
  | { field: string; oneOf: unknown[] }
  | { text: string; fields?: string[] }
  | { rule: string };

/** Whitelist de transição entre colunas; lado omitido = qualquer. */
export interface KanbanTransition {
  from?: string | string[];
  to?: string | string[];
}

export interface KanbanRulesConfig {
  /** Presente = só as transições listadas são permitidas entre colunas. */
  transitions?: KanbanTransition[];
  /** Regras nomeadas no registry: (ctx: MoveRuleContext) => true | 'motivo'. */
  rules?: string[];
  /** Regras nomeadas para movimento de ENTRIES:
   * (ctx: EntryMoveContext) => true | 'motivo'. */
  entryRules?: string[];
}

/** A configuração COMPLETA do board — serializável de ponta a ponta. */
export interface BoardConfig {
  columns: KanbanAxisInput;
  lanes?: KanbanAxisInput;
  items?: KanbanItem[];
  sort?: KanbanSortConfig;
  filters?: KanbanFilter[];
  rules?: KanbanRulesConfig;
  readOnly?: boolean;
  /** Modelo declarativo do cartão; ausente = cartão default (título/id). */
  card?: KanbanCardConfig;
}

/** Snapshot imutável do estado observável do board. */
export interface BoardState {
  readonly items: readonly KanbanItem[];
  readonly filters: readonly KanbanFilter[];
  readonly selection: readonly string[];
  readonly readOnly: boolean;
  /** Ordem atual dos grupos ESTÁTICOS de cada eixo (ids). Vazio em eixo
   * derivado (a ordem vem dos dados). Mutável via comando moveGroup. */
  readonly columnOrder: readonly string[];
  readonly laneOrder: readonly string[];
}

/** Qual eixo um comando/consulta de grupo endereça. */
export type KanbanAxis = 'columns' | 'lanes';

/** Célula = interseção coluna × lane (lane ausente quando o eixo não existe). */
export interface CellRef {
  column: string | undefined;
  lane?: string | undefined;
}

/** Destino de movimento; lados omitidos mantêm a posição atual do item. */
export interface MoveTarget {
  column?: string;
  lane?: string;
  /** Posição dentro da célula (ordem manual); ausente = fim da célula. */
  index?: number;
}

export type KanbanCommand =
  | { type: 'moveItem'; itemId: string; to: MoveTarget }
  | { type: 'addItem'; item: KanbanItem; to?: MoveTarget }
  | { type: 'updateItem'; itemId: string; changes: Record<string, unknown> }
  | { type: 'removeItem'; itemId: string }
  | { type: 'moveGroup'; axis: KanbanAxis; groupId: string; index: number }
  // entries (itens internos de card)
  | {
      type: 'moveEntry';
      cardId: string;
      field: string;
      entryId: string;
      /** Posição na lista de destino (SEM contar a entry movida). */
      index: number;
      /** Card/campo de destino; omitidos = mesmo card/campo. */
      toCardId?: string;
      toField?: string;
    }
  | { type: 'addEntry'; cardId: string; field: string; entry: KanbanEntry; index?: number }
  | {
      type: 'updateEntry';
      cardId: string;
      field: string;
      entryId: string;
      changes: Record<string, unknown>;
    }
  | { type: 'removeEntry'; cardId: string; field: string; entryId: string }
  | { type: 'setFilters'; filters: KanbanFilter[] }
  | { type: 'setSelection'; itemIds: string[] }
  | { type: 'setReadOnly'; readOnly: boolean };

export type CommandResult = { ok: true } | { ok: false; reason: string };

/** Grupo resolvido pelo query (estático ou derivado), com contagem. */
export interface KanbanGroup extends KanbanGroupDef {
  count: number;
  derived: boolean;
}

/** Contexto entregue às regras nomeadas de movimentação. As regras devem ser
 * PURAS: elas rodam tanto no preview (canMove) quanto no commit — é isso que
 * garante preview == commit. */
export interface MoveRuleContext {
  item: KanbanItem;
  from: CellRef;
  to: CellRef;
  /** Itens já presentes na célula de destino (sem contar o item movido). */
  targetCount: number;
  state: BoardState;
}

export type KanbanRuleFn = (ctx: MoveRuleContext) => true | string;
export type KanbanItemPredicate = (item: KanbanItem) => boolean;

/** Contexto entregue às regras nomeadas de movimento de ENTRY. Puras, rodam
 * no preview (canMoveEntry) e no commit — preview == commit. */
export interface EntryMoveContext {
  entry: KanbanEntry;
  fromCard: KanbanItem;
  toCard: KanbanItem;
  from: EntryRef;
  to: EntryRef;
  /** Entries já presentes na lista de destino (sem contar a movida). */
  targetCount: number;
  state: BoardState;
}

export type KanbanEntryRuleFn = (ctx: EntryMoveContext) => true | string;

// ---- Contexto do host --------------------------------------------------------

export type KanbanAction =
  | 'move'
  | 'add'
  | 'update'
  | 'remove'
  | 'entry-move'
  | 'entry-update';

/**
 * O que o HOST fornece à instância — permissões e locale.
 * Sem noção de tenant: o host entrega o adapter/contexto já contextualizados.
 * `can` roda no preview E no commit (preview == commit) e também protege o
 * undo/redo; NÃO se aplica a eventos remotos (applyRemote), que já
 * aconteceram na origem.
 */
export interface KanbanHostContext {
  can?(action: KanbanAction, item?: KanbanItem): boolean;
  locale?: string;
}

// ---- Eventos ---------------------------------------------------------------

/** Evento cancelável (before:*). `cancel()` aborta o comando; o motivo vira o
 * `reason` do CommandResult. Prefira validar em REGRAS (que rodam também no
 * preview); before:* é veto de última instância / gancho de efeito. */
export interface CancelableEvent<T> {
  readonly data: T;
  readonly canceled: boolean;
  readonly reason: string | undefined;
  cancel(reason?: string): void;
}

export interface MoveEventData {
  item: KanbanItem;
  from: CellRef;
  to: CellRef;
  index?: number;
}
export interface AddEventData {
  item: KanbanItem;
}
export interface UpdateEventData {
  item: KanbanItem;
  previous: KanbanItem;
  changes: Record<string, unknown>;
}
export interface RemoveEventData {
  item: KanbanItem;
}
export interface GroupMoveEventData {
  axis: KanbanAxis;
  groupId: string;
  from: number;
  to: number;
  /** Nova ordem completa dos ids do eixo (já aplicada nos after:*). */
  order: readonly string[];
}
export interface EntryMoveEventData {
  entry: KanbanEntry;
  from: EntryRef;
  to: EntryRef;
}
/** add/update/remove de entry num só par de eventos, discriminado por `op`. */
export interface EntryUpdateEventData {
  op: 'add' | 'update' | 'remove';
  cardId: string;
  field: string;
  entry: KanbanEntry;
  /** Presente em op='update': a entry ANTES das mudanças. */
  previous?: KanbanEntry;
  changes?: Record<string, unknown>;
}

// `type` (não `interface`): o Emitter exige `Record<string, unknown>`, e só
// alias de objeto tem a assinatura de índice implícita que satisfaz isso.
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type KanbanEvents = {
  change: BoardState;
  'before:move': CancelableEvent<MoveEventData>;
  'after:move': MoveEventData;
  'before:add': CancelableEvent<AddEventData>;
  'after:add': AddEventData;
  'before:update': CancelableEvent<UpdateEventData>;
  'after:update': UpdateEventData;
  'before:remove': CancelableEvent<RemoveEventData>;
  'after:remove': RemoveEventData;
  'before:group-move': CancelableEvent<GroupMoveEventData>;
  'after:group-move': GroupMoveEventData;
  'before:entry-move': CancelableEvent<EntryMoveEventData>;
  'after:entry-move': EntryMoveEventData;
  'before:entry-update': CancelableEvent<EntryUpdateEventData>;
  'after:entry-update': EntryUpdateEventData;
};

export interface ValidationIssue {
  path: string;
  message: string;
}
export interface ValidationResult {
  valid: boolean;
  errors: ValidationIssue[];
}
