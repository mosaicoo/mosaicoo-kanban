import {
  isFieldBlock,
  KANBAN_BLOCK_TYPES,
  KanbanBlock,
  KanbanBlockType,
} from './card';
import { BoardConfig, ValidationIssue, ValidationResult } from './types';

/**
 * Valida um BoardConfig vindo de fora (tela de configuração do host, banco,
 * arquivo). Estrutural e barata — regras nomeadas NÃO são resolvidas aqui
 * (o registry é runtime; a config só carrega nomes).
 */
export function validateConfig(config: unknown): ValidationResult {
  const errors: ValidationIssue[] = [];
  const err = (path: string, message: string) => errors.push({ path, message });

  if (typeof config !== 'object' || config === null || Array.isArray(config)) {
    err('', 'config deve ser um objeto');
    return { valid: false, errors };
  }
  const cfg = config as Partial<BoardConfig>;

  validateAxis(cfg.columns, 'columns', true, err);
  if (cfg.lanes !== undefined) validateAxis(cfg.lanes, 'lanes', false, err);

  if (cfg.items !== undefined) {
    if (!Array.isArray(cfg.items)) {
      err('items', 'deve ser um array');
    } else {
      const seen = new Set<string>();
      cfg.items.forEach((item, i) => {
        if (typeof item !== 'object' || item === null) {
          err(`items[${i}]`, 'deve ser um objeto');
          return;
        }
        const id = (item as { id?: unknown }).id;
        if (typeof id !== 'string' || id === '') {
          err(`items[${i}].id`, 'obrigatório (string não vazia)');
        } else if (seen.has(id)) {
          err(`items[${i}].id`, `duplicado: '${id}'`);
        } else {
          seen.add(id);
        }
      });
    }
  }

  if (cfg.sort !== undefined) {
    if (typeof cfg.sort !== 'object' || cfg.sort === null) {
      err('sort', 'deve ser um objeto { field, direction? }');
    } else {
      if (typeof cfg.sort.field !== 'string' || cfg.sort.field === '') {
        err('sort.field', 'obrigatório (string não vazia)');
      }
      const dir = cfg.sort.direction;
      if (dir !== undefined && dir !== 'asc' && dir !== 'desc') {
        err('sort.direction', "deve ser 'asc' ou 'desc'");
      }
    }
  }

  if (cfg.filters !== undefined && !Array.isArray(cfg.filters)) {
    err('filters', 'deve ser um array');
  }

  if (cfg.rules !== undefined) {
    if (typeof cfg.rules !== 'object' || cfg.rules === null) {
      err('rules', 'deve ser um objeto');
    } else {
      if (cfg.rules.transitions !== undefined && !Array.isArray(cfg.rules.transitions)) {
        err('rules.transitions', 'deve ser um array');
      }
      if (cfg.rules.rules !== undefined) {
        if (!Array.isArray(cfg.rules.rules)) {
          err('rules.rules', 'deve ser um array de nomes');
        } else {
          cfg.rules.rules.forEach((name, i) => {
            if (typeof name !== 'string' || name === '') {
              err(`rules.rules[${i}]`, 'deve ser um nome (string não vazia)');
            }
          });
        }
      }
      if (cfg.rules.entryRules !== undefined) {
        if (!Array.isArray(cfg.rules.entryRules)) {
          err('rules.entryRules', 'deve ser um array de nomes');
        } else {
          cfg.rules.entryRules.forEach((name, i) => {
            if (typeof name !== 'string' || name === '') {
              err(`rules.entryRules[${i}]`, 'deve ser um nome (string não vazia)');
            }
          });
        }
      }
    }
  }

  if (cfg.card !== undefined) {
    if (typeof cfg.card !== 'object' || cfg.card === null) {
      err('card', 'deve ser um objeto { blocks }');
    } else {
      if (
        cfg.card.dragHandle !== undefined &&
        typeof cfg.card.dragHandle !== 'boolean'
      ) {
        err('card.dragHandle', 'deve ser boolean');
      }
      if (!Array.isArray(cfg.card.blocks)) {
        err('card.blocks', 'deve ser um array');
      } else {
        cfg.card.blocks.forEach((block, i) =>
          validateBlock(block, `card.blocks[${i}]`, err),
        );
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

const KNOWN_BLOCK_TYPES = new Set<string>(KANBAN_BLOCK_TYPES);

function validateBlock(
  block: unknown,
  path: string,
  err: (path: string, message: string) => void,
): void {
  if (typeof block !== 'object' || block === null || Array.isArray(block)) {
    err(path, 'deve ser um objeto de bloco');
    return;
  }
  const b = block as Partial<KanbanBlock> & { [k: string]: unknown };
  const type = b.type as KanbanBlockType | undefined;
  if (typeof type !== 'string' || !KNOWN_BLOCK_TYPES.has(type)) {
    err(`${path}.type`, `tipo de bloco desconhecido: ${String(type)}`);
    return;
  }

  if (isFieldBlock(type)) {
    if (typeof b['field'] !== 'string' || b['field'] === '') {
      err(`${path}.field`, `bloco '${type}' exige field (string não vazia)`);
    }
  }

  if (b['class'] !== undefined) {
    const cls = b['class'];
    const ok =
      typeof cls === 'string' ||
      (Array.isArray(cls) && cls.every((c) => typeof c === 'string'));
    if (!ok) err(`${path}.class`, 'deve ser string ou lista de strings');
  }

  switch (type) {
    case 'facts': {
      const items = b['items'];
      if (!Array.isArray(items)) {
        err(`${path}.items`, "bloco 'facts' exige items (array)");
      } else {
        items.forEach((fact, i) => {
          if (
            typeof fact !== 'object' ||
            fact === null ||
            typeof (fact as { field?: unknown }).field !== 'string'
          ) {
            err(`${path}.items[${i}].field`, 'obrigatório (string)');
          }
        });
      }
      break;
    }
    case 'actions': {
      const items = b['items'];
      if (!Array.isArray(items)) {
        err(`${path}.items`, "bloco 'actions' exige items (array)");
      } else {
        items.forEach((action, i) => {
          const a = action as { id?: unknown; label?: unknown };
          if (typeof a?.id !== 'string' || a.id === '') {
            err(`${path}.items[${i}].id`, 'obrigatório (string não vazia)');
          }
          if (typeof a?.label !== 'string') {
            err(`${path}.items[${i}].label`, 'obrigatório (string)');
          }
        });
      }
      break;
    }
    case 'icon':
      if (typeof b['icon'] !== 'string' || b['icon'] === '') {
        err(`${path}.icon`, "bloco 'icon' exige icon (string não vazia)");
      }
      break;
    case 'custom':
      if (typeof b['renderer'] !== 'string' || b['renderer'] === '') {
        err(`${path}.renderer`, "bloco 'custom' exige renderer (nome do registry)");
      }
      break;
    case 'row': {
      const blocks = b['blocks'];
      if (!Array.isArray(blocks)) {
        err(`${path}.blocks`, "bloco 'row' exige blocks (array)");
      } else {
        blocks.forEach((child, i) =>
          validateBlock(child, `${path}.blocks[${i}]`, err),
        );
      }
      break;
    }
  }
}

function validateAxis(
  axis: unknown,
  path: string,
  required: boolean,
  err: (path: string, message: string) => void,
): void {
  if (axis === undefined) {
    if (required) err(path, 'obrigatório');
    return;
  }

  const groups = Array.isArray(axis)
    ? axis
    : typeof axis === 'object' && axis !== null
      ? (axis as { groups?: unknown }).groups
      : undefined;

  if (!Array.isArray(axis) && (typeof axis !== 'object' || axis === null)) {
    err(path, 'deve ser um array de grupos ou um objeto de eixo');
    return;
  }

  if (!Array.isArray(axis)) {
    const cfg = axis as {
      field?: unknown;
      sortGroups?: unknown;
      groups?: unknown;
      reorderable?: unknown;
    };
    if (cfg.field !== undefined && (typeof cfg.field !== 'string' || cfg.field === '')) {
      err(`${path}.field`, 'deve ser uma string não vazia');
    }
    if (cfg.reorderable !== undefined && typeof cfg.reorderable !== 'boolean') {
      err(`${path}.reorderable`, 'deve ser boolean');
    }
    if (
      cfg.sortGroups !== undefined &&
      cfg.sortGroups !== 'asc' &&
      cfg.sortGroups !== 'desc'
    ) {
      err(`${path}.sortGroups`, "deve ser 'asc' ou 'desc'");
    }
    if (cfg.groups === undefined && cfg.field === undefined) {
      err(path, 'eixo derivado precisa de field; eixo estático precisa de groups');
    }
    if (cfg.groups !== undefined && !Array.isArray(cfg.groups)) {
      err(`${path}.groups`, 'deve ser um array');
      return;
    }
  } else if (axis.length === 0 && required) {
    err(path, 'precisa de ao menos um grupo');
  }

  if (Array.isArray(groups)) {
    const seen = new Set<string>();
    groups.forEach((g, i) => {
      const id = typeof g === 'string' ? g : (g as { id?: unknown })?.id;
      if (typeof id !== 'string' || id === '') {
        err(`${path}[${i}].id`, 'obrigatório (string não vazia)');
      } else if (seen.has(id)) {
        err(`${path}[${i}].id`, `duplicado: '${id}'`);
      } else {
        seen.add(id);
      }
      if (typeof g === 'object' && g !== null) {
        const limit = (g as { limit?: unknown }).limit;
        if (limit !== undefined && (typeof limit !== 'number' || limit < 0)) {
          err(`${path}[${i}].limit`, 'deve ser um número >= 0');
        }
      }
    });
  }
}
