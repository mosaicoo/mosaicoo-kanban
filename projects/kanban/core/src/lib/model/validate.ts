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
    }
  }

  return { valid: errors.length === 0, errors };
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
    const cfg = axis as { field?: unknown; sortGroups?: unknown; groups?: unknown };
    if (cfg.field !== undefined && (typeof cfg.field !== 'string' || cfg.field === '')) {
      err(`${path}.field`, 'deve ser uma string não vazia');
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
