import { KanbanBlockType } from '@mosaicoo/kanban/core';

/**
 * Metadados do Designer — a tela é GERADA a partir destas tabelas, não de
 * formulários escritos à mão por tipo. Adicionar um token ou um campo de
 * bloco aqui é o suficiente para ele aparecer na tela.
 */

// ---- Tema (tokens --mkb-*) ---------------------------------------------------

export interface TokenDef {
  /** Nome CSS completo (--mkb-…). */
  token: string;
  label: string;
  kind: 'color' | 'text';
  /** Default de fábrica (para reset e para exportar só o que mudou). */
  default: string;
}

export interface TokenGroup {
  label: string;
  tokens: TokenDef[];
}

/** Espelho de styles/kanban-tokens.css (defaults de fábrica). */
export const TOKEN_GROUPS: TokenGroup[] = [
  {
    label: 'Espaçamento',
    tokens: [
      { token: '--mkb-column-gap', label: 'Entre colunas', kind: 'text', default: '12px' },
      { token: '--mkb-lane-gap', label: 'Entre lanes', kind: 'text', default: '12px' },
      { token: '--mkb-card-gap', label: 'Entre cartões', kind: 'text', default: '8px' },
      { token: '--mkb-entry-gap', label: 'Entre itens do cartão', kind: 'text', default: '4px' },
      { token: '--mkb-block-gap', label: 'Entre blocos do cartão', kind: 'text', default: '8px' },
      { token: '--mkb-fact-gap', label: 'Entre fatos (facts)', kind: 'text', default: '10px' },
      { token: '--mkb-card-padding', label: 'Interno do cartão', kind: 'text', default: '10px 12px' },
      { token: '--mkb-cell-padding', label: 'Interno da célula', kind: 'text', default: '4px 8px 10px' },
      { token: '--mkb-header-padding', label: 'Interno dos cabeçalhos', kind: 'text', default: '10px 12px' },
      { token: '--mkb-column-width', label: 'Largura da coluna', kind: 'text', default: 'clamp(220px, 26vw, 320px)' },
      { token: '--mkb-grid-column-width', label: 'Largura da coluna (grade de lanes)', kind: 'text', default: 'var(--mkb-column-width)' },
      { token: '--mkb-lane-label-width', label: 'Largura do rótulo da lane', kind: 'text', default: '140px' },
    ],
  },
  {
    label: 'Cores',
    tokens: [
      { token: '--mkb-surface', label: 'Fundo do board', kind: 'color', default: '#f6f5f8' },
      { token: '--mkb-column-bg', label: 'Fundo da coluna', kind: 'color', default: '#efedf3' },
      { token: '--mkb-card-bg', label: 'Fundo do cartão', kind: 'color', default: '#ffffff' },
      { token: '--mkb-border', label: 'Borda', kind: 'color', default: '#e3e0ea' },
      { token: '--mkb-border-strong', label: 'Borda forte', kind: 'color', default: '#c9c4d4' },
      { token: '--mkb-foreground', label: 'Texto', kind: 'color', default: '#241f33' },
      { token: '--mkb-muted', label: 'Texto secundário', kind: 'color', default: '#6f6a7c' },
      { token: '--mkb-accent', label: 'Realce (accent)', kind: 'color', default: '#5e35b1' },
      { token: '--mkb-accent-contrast', label: 'Contraste do realce', kind: 'color', default: '#ffffff' },
      { token: '--mkb-danger', label: 'Perigo', kind: 'color', default: '#b3261e' },
      { token: '--mkb-warning', label: 'Alerta', kind: 'color', default: '#9a6b00' },
      { token: '--mkb-success', label: 'Sucesso', kind: 'color', default: '#1b6e3c' },
      { token: '--mkb-info', label: 'Informação', kind: 'color', default: '#2264c4' },
    ],
  },
  {
    label: 'Forma e movimento',
    tokens: [
      { token: '--mkb-radius', label: 'Raio (containers)', kind: 'text', default: '10px' },
      { token: '--mkb-radius-sm', label: 'Raio (cartões/controles)', kind: 'text', default: '6px' },
      { token: '--mkb-dur', label: 'Duração (hover/foco)', kind: 'text', default: '150ms' },
      { token: '--mkb-dur-move', label: 'Duração (movimento/settle)', kind: 'text', default: '180ms' },
    ],
  },
];

// ---- Campos por tipo de bloco do cartão -------------------------------------

export type FieldKind =
  | 'text'
  | 'number'
  | 'toggle'
  | 'select'
  | 'csv'
  | 'json'
  | 'facts'
  | 'card-actions'
  | 'capabilities';

export interface BlockFieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  options?: string[];
  hint?: string;
}

const COMMON: BlockFieldDef[] = [
  { key: 'label', label: 'Rótulo (label)', kind: 'text' },
  { key: 'class', label: 'Classes CSS (separadas por espaço)', kind: 'csv' },
];

const FIELD: BlockFieldDef = {
  key: 'field',
  label: 'Campo do item',
  kind: 'text',
  hint: 'Nome do campo lido no card (ex.: titulo)',
};

const TONES = ['neutral', 'info', 'success', 'warning', 'danger'];

/** Descritores dos campos editáveis de cada tipo de bloco. */
export const BLOCK_FIELDS: Record<KanbanBlockType, BlockFieldDef[]> = {
  text: [
    FIELD,
    { key: 'variant', label: 'Variante', kind: 'select', options: ['', 'title', 'subtitle', 'body', 'caption', 'highlight'] },
    { key: 'prefix', label: 'Prefixo', kind: 'text' },
    { key: 'suffix', label: 'Sufixo', kind: 'text' },
    { key: 'format', label: 'Formatador (format:*)', kind: 'text', hint: 'Nome no registry do host' },
    { key: 'clamp', label: 'Máx. de linhas', kind: 'number' },
    ...COMMON,
  ],
  number: [
    FIELD,
    { key: 'variant', label: 'Variante', kind: 'select', options: ['', 'body', 'highlight'] },
    { key: 'style', label: 'Estilo', kind: 'select', options: ['', 'decimal', 'currency', 'percent'] },
    { key: 'currency', label: 'Moeda (ISO)', kind: 'text', hint: 'ex.: BRL' },
    { key: 'decimals', label: 'Casas decimais', kind: 'number' },
    { key: 'prefix', label: 'Prefixo', kind: 'text' },
    { key: 'suffix', label: 'Sufixo', kind: 'text' },
    ...COMMON,
  ],
  date: [
    FIELD,
    { key: 'dateStyle', label: 'Formato', kind: 'select', options: ['', 'short', 'medium', 'long', 'full'] },
    { key: 'relative', label: 'Relativo (há 2 dias)', kind: 'toggle' },
    ...COMMON,
  ],
  time: [
    FIELD,
    { key: 'timeStyle', label: 'Formato', kind: 'select', options: ['', 'short', 'medium'] },
    ...COMMON,
  ],
  datetime: [
    FIELD,
    { key: 'dateStyle', label: 'Formato (data)', kind: 'select', options: ['', 'short', 'medium', 'long', 'full'] },
    { key: 'timeStyle', label: 'Formato (hora)', kind: 'select', options: ['', 'short', 'medium'] },
    { key: 'relative', label: 'Relativo', kind: 'toggle' },
    ...COMMON,
  ],
  image: [
    FIELD,
    { key: 'alt', label: 'Texto alternativo', kind: 'text' },
    { key: 'rounded', label: 'Arredondada', kind: 'toggle' },
    ...COMMON,
  ],
  tag: [
    FIELD,
    { key: 'tone', label: 'Tom', kind: 'select', options: ['', ...TONES] },
    { key: 'map', label: 'Mapa valor → estilo (JSON)', kind: 'json', hint: '{"ok": {"label": "OK", "tone": "success", "icon": "check"}}' },
    ...COMMON,
  ],
  badge: [
    FIELD,
    { key: 'icon', label: 'Ícone (icon:*)', kind: 'text' },
    { key: 'tone', label: 'Tom', kind: 'select', options: ['', ...TONES] },
    { key: 'showText', label: 'Mostrar texto', kind: 'toggle' },
    { key: 'map', label: 'Mapa valor → estilo (JSON)', kind: 'json' },
    ...COMMON,
  ],
  icon: [
    { key: 'icon', label: 'Ícone (icon:*)', kind: 'text' },
    { key: 'tone', label: 'Tom', kind: 'select', options: ['', ...TONES] },
    ...COMMON,
  ],
  avatar: [
    { key: 'nameField', label: 'Campo do nome', kind: 'text' },
    { key: 'photoField', label: 'Campo da foto (URL)', kind: 'text' },
    ...COMMON,
  ],
  facts: [{ key: 'items', label: 'Fatos', kind: 'facts' }, ...COMMON],
  items: [
    FIELD,
    { key: 'labelField', label: 'Campo do rótulo', kind: 'text', hint: 'default: label' },
    { key: 'checkField', label: 'Campo de conclusão', kind: 'text', hint: 'ex.: done' },
    { key: 'capabilities', label: 'Capacidades', kind: 'capabilities' },
    { key: 'actions', label: 'Ações por item', kind: 'card-actions' },
    { key: 'showProgress', label: 'Mostrar progresso (N/M)', kind: 'toggle' },
    { key: 'maxVisible', label: 'Máx. visíveis', kind: 'number' },
    ...COMMON,
  ],
  alert: [
    FIELD,
    { key: 'tone', label: 'Tom', kind: 'select', options: ['', ...TONES] },
    { key: 'icon', label: 'Ícone (icon:*)', kind: 'text' },
    ...COMMON,
  ],
  progress: [
    FIELD,
    { key: 'max', label: 'Máximo', kind: 'number' },
    { key: 'tone', label: 'Tom', kind: 'select', options: ['', ...TONES] },
    ...COMMON,
  ],
  divider: [...COMMON],
  actions: [{ key: 'items', label: 'Ações', kind: 'card-actions' }, ...COMMON],
  row: [
    { key: 'align', label: 'Alinhamento', kind: 'select', options: ['', 'start', 'center', 'end', 'between'] },
    { key: 'wrap', label: 'Quebrar linha', kind: 'toggle' },
    ...COMMON,
  ],
  custom: [
    { key: 'renderer', label: 'Renderer (renderer:*)', kind: 'text', hint: 'Nome no registry do host' },
    ...COMMON,
  ],
};

/** Tipos de bloco oferecidos no "adicionar bloco" (ordem de exibição). */
export const BLOCK_TYPE_LABELS: Array<{ type: KanbanBlockType; label: string }> = [
  { type: 'text', label: 'Texto' },
  { type: 'number', label: 'Número' },
  { type: 'date', label: 'Data' },
  { type: 'time', label: 'Hora' },
  { type: 'datetime', label: 'Data e hora' },
  { type: 'image', label: 'Imagem' },
  { type: 'tag', label: 'Tag' },
  { type: 'badge', label: 'Selo (badge)' },
  { type: 'icon', label: 'Ícone' },
  { type: 'avatar', label: 'Avatar' },
  { type: 'facts', label: 'Fatos (ícone + valor)' },
  { type: 'items', label: 'Itens internos (checklist/ações)' },
  { type: 'alert', label: 'Alerta' },
  { type: 'progress', label: 'Progresso' },
  { type: 'divider', label: 'Divisor' },
  { type: 'actions', label: 'Ações do cartão' },
  { type: 'row', label: 'Linha (composição horizontal)' },
  { type: 'custom', label: 'Custom (renderer do host)' },
];
