import { describe, expect, it } from 'vitest';

import { KanbanRegistry } from '@mosaicoo/kanban/core';

import {
  formatDate,
  formatNumber,
  formatRelative,
  formatText,
  initials,
  resolveIcon,
} from './format';

const item = { id: '1', nome: 'Ana' };

describe('formatText', () => {
  it('aplica prefixo/sufixo e vazio quando o campo não existe', () => {
    expect(formatText('Ana', { prefix: '@' }, item, {})).toBe('@Ana');
    expect(formatText(undefined, {}, item, {})).toBe('');
  });

  it('formatador custom do registry tem precedência', () => {
    const registry = new KanbanRegistry().register(
      'format:grito',
      (v: unknown) => String(v).toUpperCase() + '!',
    );
    expect(formatText('oi', { format: 'format:grito' }, item, { registry })).toBe('OI!');
  });
});

describe('formatNumber', () => {
  it('moeda BRL com locale pt-BR', () => {
    const out = formatNumber(3500, { style: 'currency', currency: 'BRL' }, { locale: 'pt-BR' });
    expect(out).toContain('3.500');
    expect(out).toContain('R$');
  });

  it('decimais fixos, prefixo/sufixo e não-número passa cru', () => {
    expect(formatNumber(0.5, { style: 'percent' }, { locale: 'en-US' })).toBe('50%');
    expect(formatNumber(2, { suffix: ' vagas' }, {})).toBe('2 vagas');
    expect(formatNumber('n/d', {}, {})).toBe('n/d');
  });
});

describe('formatDate', () => {
  it('data absoluta e valor inválido passa cru', () => {
    const out = formatDate('2026-03-15T10:00:00Z', { dateStyle: 'short' }, { locale: 'pt-BR' });
    expect(out).toMatch(/\d/);
    expect(formatDate('não-data', {}, {})).toBe('não-data');
    expect(formatDate(undefined, {}, {})).toBe('');
  });

  it('relativo produz frase (Intl.RelativeTimeFormat)', () => {
    const past = new Date(Date.now() - 3 * 3600_000);
    const out = formatDate(past, { relative: true }, { locale: 'pt-BR' });
    expect(out).toMatch(/h|hora/); // "há 3 horas"
    expect(typeof formatRelative(past, 'en-US')).toBe('string');
  });
});

describe('resolveIcon', () => {
  it('SVG registrado vira markup; texto vira texto; ausente cai no nome', () => {
    const registry = new KanbanRegistry()
      .register('icon:bed', '<svg><rect/></svg>')
      .register('icon:car', '🚗');
    expect(resolveIcon('bed', registry)).toEqual({ markup: '<svg><rect/></svg>' });
    expect(resolveIcon('car', registry)).toEqual({ text: '🚗' });
    expect(resolveIcon('fantasma', registry)).toEqual({ text: 'fantasma' });
    expect(resolveIcon(undefined)).toEqual({});
  });
});

describe('initials', () => {
  it('primeira + última inicial', () => {
    expect(initials('Ana Paula Souza')).toBe('AS');
    expect(initials('Lucas')).toBe('L');
    expect(initials('')).toBe('?');
  });
});
