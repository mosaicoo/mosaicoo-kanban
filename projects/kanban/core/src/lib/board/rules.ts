import {
  KanbanGroupDef,
  KanbanRuleFn,
  KanbanTransition,
  MoveRuleContext,
} from '../model/types';
import { KanbanRegistry } from '../registry/registry';

/** Motivos padronizados de recusa (regras nomeadas retornam texto livre). */
export const MOVE_REASONS = {
  readOnly: 'read-only',
  locked: 'locked',
  transitionNotAllowed: 'transition-not-allowed',
  wipLimit: 'wip-limit',
  notFound: 'not-found',
  unknownGroup: 'unknown-group',
  forbidden: 'forbidden',
  notReorderable: 'not-reorderable',
  canceled: 'canceled',
  destroyed: 'destroyed',
} as const;

export interface MoveEvaluation {
  ctx: MoveRuleContext;
  fromColumnGroup: KanbanGroupDef | undefined;
  toColumnGroup: KanbanGroupDef | undefined;
  fromLaneGroup: KanbanGroupDef | undefined;
  toLaneGroup: KanbanGroupDef | undefined;
  /** Itens na COLUNA de destino (sem o item movido) — base do WIP de coluna. */
  targetColumnCount: number;
  /** Itens na LANE de destino (sem o item movido) — base do WIP de lane. */
  targetLaneCount: number;
  transitions: KanbanTransition[] | undefined;
  ruleNames: string[] | undefined;
  registry: KanbanRegistry;
}

const sideMatches = (side: string | string[] | undefined, value: string | undefined) =>
  side === undefined ||
  (Array.isArray(side) ? side.includes(value as string) : side === value);

/**
 * Cadeia única de validação de movimento — usada tanto pelo preview
 * (canMove) quanto pelo commit (moveItem): preview == commit por construção.
 * Ordem: locked → transições → WIP → regras nomeadas.
 */
export function evaluateMove(ev: MoveEvaluation): true | string {
  const { ctx } = ev;
  const columnChanged = ctx.from.column !== ctx.to.column;
  const laneChanged = ctx.from.lane !== ctx.to.lane;

  if (columnChanged && (ev.fromColumnGroup?.locked || ev.toColumnGroup?.locked)) {
    return MOVE_REASONS.locked;
  }
  if (laneChanged && (ev.fromLaneGroup?.locked || ev.toLaneGroup?.locked)) {
    return MOVE_REASONS.locked;
  }

  if (columnChanged && ev.transitions) {
    const allowed = ev.transitions.some(
      (t) => sideMatches(t.from, ctx.from.column) && sideMatches(t.to, ctx.to.column),
    );
    if (!allowed) return MOVE_REASONS.transitionNotAllowed;
  }

  const colLimit = ev.toColumnGroup?.limit;
  if (columnChanged && colLimit !== undefined && ev.targetColumnCount >= colLimit) {
    return MOVE_REASONS.wipLimit;
  }
  const laneLimit = ev.toLaneGroup?.limit;
  if (laneChanged && laneLimit !== undefined && ev.targetLaneCount >= laneLimit) {
    return MOVE_REASONS.wipLimit;
  }

  for (const name of ev.ruleNames ?? []) {
    const rule = ev.registry.get<KanbanRuleFn>(name);
    if (!rule) return `regra não registrada: ${name}`;
    const verdict = rule(ctx);
    if (verdict !== true) return verdict;
  }

  return true;
}
