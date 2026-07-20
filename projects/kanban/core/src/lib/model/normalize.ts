import { BoardConfig, KanbanAxisInput, KanbanGroupDef } from './types';

/** Eixo normalizado para uso interno. `groups` vazio ⇔ eixo derivado. */
export interface NormalizedAxis {
  field: string;
  isStatic: boolean;
  groups: KanbanGroupDef[];
  sortGroups?: 'asc' | 'desc';
  reorderable: boolean;
}

export interface NormalizedConfig {
  columns: NormalizedAxis;
  lanes: NormalizedAxis | null;
}

const toGroupDef = (g: string | KanbanGroupDef): KanbanGroupDef =>
  typeof g === 'string' ? { id: g } : { ...g };

export function normalizeAxis(
  input: KanbanAxisInput,
  defaultField: string,
): NormalizedAxis {
  if (Array.isArray(input)) {
    return {
      field: defaultField,
      isStatic: true,
      groups: input.map(toGroupDef),
      reorderable: false,
    };
  }
  const groups = input.groups?.map(toGroupDef) ?? [];
  return {
    field: input.field ?? defaultField,
    isStatic: groups.length > 0,
    groups,
    sortGroups: input.sortGroups,
    reorderable: input.reorderable === true,
  };
}

export function normalizeConfig(config: BoardConfig): NormalizedConfig {
  return {
    columns: normalizeAxis(config.columns, 'column'),
    lanes: config.lanes ? normalizeAxis(config.lanes, 'lane') : null,
  };
}
