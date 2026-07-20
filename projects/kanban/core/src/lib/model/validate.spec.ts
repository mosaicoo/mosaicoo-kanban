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

describe('validateConfig — cartão declarativo', () => {
  it('aceita uma árvore de blocos rica e serializável (round-trip JSON)', () => {
    const card = JSON.parse(
      JSON.stringify({
        blocks: [
          { type: 'text', field: 'nome', variant: 'title', class: ['t', 'u'] },
          { type: 'image', field: 'foto' },
          { type: 'row', blocks: [
            { type: 'number', field: 'valor', style: 'currency', currency: 'BRL' },
            { type: 'badge', field: 'situacao', map: { ok: { tone: 'success', icon: 'check' } } },
          ] },
          { type: 'facts', items: [{ field: 'quartos', icon: 'bed' }] },
          { type: 'date', field: 'criadoEm', relative: true },
          { type: 'actions', items: [{ id: 'abrir', label: 'Abrir' }] },
        ],
      }),
    );
    expect(validateConfig({ columns: ['a'], card }).valid).toBe(true);
  });

  it('rejeita tipo desconhecido, field faltando e class inválida', () => {
    const result = validateConfig({
      columns: ['a'],
      card: {
        blocks: [
          { type: 'foobar' },
          { type: 'text' },
          { type: 'text', field: 'x', class: 42 },
        ],
      },
    });
    expect(result.valid).toBe(false);
    expect(result.errors.map((e) => e.path)).toEqual([
      'card.blocks[0].type',
      'card.blocks[1].field',
      'card.blocks[2].class',
    ]);
  });

  it('card.dragHandle deve ser boolean; entryRules deve ser lista de nomes', () => {
    expect(
      validateConfig({ columns: ['a'], card: { dragHandle: 'sim', blocks: [] } }).errors[0]?.path,
    ).toBe('card.dragHandle');
    expect(
      validateConfig({ columns: ['a'], rules: { entryRules: [''] } }).errors[0]?.path,
    ).toBe('rules.entryRules[0]');
    expect(
      validateConfig({
        columns: ['a'],
        card: { dragHandle: true, blocks: [] },
        rules: { entryRules: ['rule:x'] },
      }).valid,
    ).toBe(true);
  });

  it('valida recursivamente os blocos dentro de row', () => {
    const result = validateConfig({
      columns: ['a'],
      card: { blocks: [{ type: 'row', blocks: [{ type: 'number' }] }] },
    });
    expect(result.valid).toBe(false);
    expect(result.errors[0]?.path).toBe('card.blocks[0].blocks[0].field');
  });

  it('exige items/renderer/icon nos blocos que pedem', () => {
    const result = validateConfig({
      columns: ['a'],
      card: {
        blocks: [
          { type: 'facts' },
          { type: 'actions', items: [{ label: 'sem id' }] },
          { type: 'icon' },
          { type: 'custom' },
        ],
      },
    });
    expect(result.valid).toBe(false);
    expect(result.errors.map((e) => e.path)).toEqual([
      'card.blocks[0].items',
      'card.blocks[1].items[0].id',
      'card.blocks[2].icon',
      'card.blocks[3].renderer',
    ]);
  });
});

describe('normalizeAxis', () => {
  it('array de strings vira eixo estático com field default', () => {
    const axis = normalizeAxis(['todo', 'done'], 'column');
    expect(axis).toEqual({
      field: 'column',
      isStatic: true,
      groups: [{ id: 'todo' }, { id: 'done' }],
      reorderable: false,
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
