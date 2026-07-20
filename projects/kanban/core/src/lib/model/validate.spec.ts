import { describe, expect, it } from 'vitest';

import { normalizeAxis } from './normalize';
import { validateConfig } from './validate';

describe('validateConfig', () => {
  it('aceita a config mínima (nível 1 da API progressiva)', () => {
    const result = validateConfig({
      columns: ['todo', 'doing', 'done'],
      items: [{ id: '1', title: 'Tarefa', column: 'todo' }],
    });
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('aceita config completa serializada (round-trip JSON)', () => {
    const config = JSON.parse(
      JSON.stringify({
        columns: { field: 'stage', groups: [{ id: 'novo' }, { id: 'proposta', limit: 3 }] },
        lanes: { field: 'corretor' },
        items: [{ id: 'a', stage: 'novo', corretor: 'ana' }],
        sort: { field: 'prioridade', direction: 'desc' },
        filters: [{ field: 'tipo', equals: 'apartamento' }],
        rules: { transitions: [{ from: 'novo', to: 'proposta' }], rules: ['rule:x'] },
        readOnly: false,
      }),
    );
    expect(validateConfig(config).valid).toBe(true);
  });

  it('rejeita não-objeto e columns ausente/vazio', () => {
    expect(validateConfig(null).valid).toBe(false);
    expect(validateConfig('x').valid).toBe(false);
    expect(validateConfig({}).valid).toBe(false);
    expect(validateConfig({ columns: [] }).valid).toBe(false);
  });

  it('acusa ids duplicados (grupos e itens) com o path', () => {
    const result = validateConfig({
      columns: ['a', 'a'],
      items: [{ id: '1' }, { id: '1' }],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.map((e) => e.path)).toEqual(['columns[1].id', 'items[1].id']);
  });

  it('rejeita eixo derivado sem field e limit negativo', () => {
    expect(validateConfig({ columns: {} }).valid).toBe(false);
    expect(
      validateConfig({ columns: [{ id: 'a', limit: -1 }] }).valid,
    ).toBe(false);
  });

  it('rejeita sort/rules malformados', () => {
    expect(validateConfig({ columns: ['a'], sort: { field: '' } }).valid).toBe(false);
    expect(
      validateConfig({ columns: ['a'], sort: { field: 'x', direction: 'up' } }).valid,
    ).toBe(false);
    expect(validateConfig({ columns: ['a'], rules: { rules: [''] } }).valid).toBe(false);
  });
});

describe('normalizeAxis', () => {
  it('array de strings vira eixo estático com field default', () => {
    const axis = normalizeAxis(['todo', 'done'], 'column');
    expect(axis).toEqual({
      field: 'column',
      isStatic: true,
      groups: [{ id: 'todo' }, { id: 'done' }],
    });
  });

  it('objeto sem groups vira eixo derivado', () => {
    const axis = normalizeAxis({ field: 'terminal', sortGroups: 'asc' }, 'lane');
    expect(axis.isStatic).toBe(false);
    expect(axis.field).toBe('terminal');
    expect(axis.sortGroups).toBe('asc');
  });

  it('não muta a config de entrada (grupos são copiados)', () => {
    const input = [{ id: 'a', limit: 1 }];
    const axis = normalizeAxis(input, 'column');
    axis.groups[0]!.limit = 99;
    expect(input[0]!.limit).toBe(1);
  });
});
