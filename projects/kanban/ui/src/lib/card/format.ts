import { KanbanItem, KanbanRegistry } from '@mosaicoo/kanban/core';

/** Contexto de formatação: locale do host + registry (formatadores custom). */
export interface FormatContext {
  locale?: string;
  registry?: KanbanRegistry;
}

export type CustomFormatter = (value: unknown, item: KanbanItem) => string;

const isEmpty = (v: unknown): boolean =>
  v === undefined || v === null || v === '';

const toDate = (value: unknown): Date | null => {
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number' || typeof value === 'string') {
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
};

/** Texto simples com prefixo/sufixo; `format` (registry) tem precedência. */
export function formatText(
  value: unknown,
  opts: { prefix?: string; suffix?: string; format?: string },
  item: KanbanItem,
  ctx: FormatContext,
): string {
  if (opts.format) {
    const fn = ctx.registry?.get<CustomFormatter>(opts.format);
    if (fn) return fn(value, item);
  }
  if (isEmpty(value)) return '';
  return `${opts.prefix ?? ''}${String(value)}${opts.suffix ?? ''}`;
}

export function formatNumber(
  value: unknown,
  opts: {
    style?: 'decimal' | 'currency' | 'percent';
    currency?: string;
    decimals?: number;
    prefix?: string;
    suffix?: string;
  },
  ctx: FormatContext,
): string {
  if (isEmpty(value)) return '';
  const num = typeof value === 'number' ? value : Number(value);
  if (isNaN(num)) return String(value);
  const formatted = new Intl.NumberFormat(ctx.locale, {
    style: opts.style ?? 'decimal',
    currency: opts.currency,
    minimumFractionDigits: opts.decimals,
    maximumFractionDigits: opts.decimals,
  }).format(num);
  return `${opts.prefix ?? ''}${formatted}${opts.suffix ?? ''}`;
}

export function formatDate(
  value: unknown,
  opts: {
    dateStyle?: 'short' | 'medium' | 'long' | 'full';
    timeStyle?: 'short' | 'medium';
    relative?: boolean;
    withTime?: boolean;
    withDate?: boolean;
  },
  ctx: FormatContext,
): string {
  if (isEmpty(value)) return '';
  const date = toDate(value);
  if (!date) return String(value);
  if (opts.relative) return formatRelative(date, ctx.locale);
  return new Intl.DateTimeFormat(ctx.locale, {
    dateStyle: opts.withDate === false ? undefined : (opts.dateStyle ?? 'medium'),
    timeStyle: opts.withTime ? (opts.timeStyle ?? 'short') : undefined,
  }).format(date);
}

const RELATIVE_UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 31536000000],
  ['month', 2592000000],
  ['week', 604800000],
  ['day', 86400000],
  ['hour', 3600000],
  ['minute', 60000],
  ['second', 1000],
];

/** "há 4 horas" / "em 2 dias" via Intl.RelativeTimeFormat, maior unidade. */
export function formatRelative(date: Date, locale?: string): string {
  const diff = date.getTime() - Date.now();
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  for (const [unit, ms] of RELATIVE_UNITS) {
    if (abs >= ms || unit === 'second') {
      return rtf.format(Math.round(diff / ms), unit);
    }
  }
  return rtf.format(0, 'second');
}

/**
 * Resolve um ícone pelo nome no registry (`icon:<nome>`, valor registrado pelo
 * host). Retorna { markup } quando o valor é SVG/HTML (host-confiável → seguro
 * dar bypass) ou { text } para emoji/rótulo curto. Nome não registrado cai no
 * próprio nome como texto (fallback visível, não quebra o layout).
 */
export function resolveIcon(
  name: string | undefined,
  registry?: KanbanRegistry,
): { markup?: string; text?: string } {
  if (!name) return {};
  const value = registry?.get<string>(`icon:${name}`);
  if (typeof value === 'string') {
    return value.trimStart().startsWith('<') ? { markup: value } : { text: value };
  }
  return { text: name };
}

/** Iniciais para o avatar sem foto (ex.: "Ana Paula" → "AP"). */
export function initials(name: unknown): string {
  if (typeof name !== 'string' || name.trim() === '') return '?';
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}
