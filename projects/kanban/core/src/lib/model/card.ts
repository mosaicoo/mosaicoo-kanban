/**
 * Modelo DECLARATIVO de cartão — serializável (docs/01 §4). O cartão é uma
 * LISTA ORDENADA de blocos tipados; qualquer tipo pode repetir à vontade, em
 * qualquer posição (três `date`, dois `text`… tudo válido). Nenhum campo do
 * item é especial — até o título é só um bloco `text` apontando um campo.
 *
 * Estilo NÃO mora aqui (docs: decisão de F5.5): posicionamento/altura/tema são
 * CSS externo. Cada bloco carrega apenas `class` (combinação de classes do
 * host) e recebe classes-base estáveis (`mkb-block`, `mkb-block-<tipo>`…) que
 * são o CONTRATO de estilo. `tone` é a exceção — carrega SIGNIFICADO
 * (a11y/semântica), não só aparência, e vira `mkb-tone-<tom>`.
 */

export type KanbanTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

/** Estilo aplicado a um VALOR (mapa valor→estilo em tag/badge). */
export interface KanbanValueStyle {
  /** Rótulo exibido no lugar do valor cru. */
  label?: string;
  tone?: KanbanTone;
  /** Nome de ícone resolvido no registry (`icon:<nome>`). */
  icon?: string;
}

/** Um "fato" inline (ex.: 2 🛏, 3 🛁) — campo + ícone opcional. */
export interface KanbanFact {
  field: string;
  icon?: string;
  prefix?: string;
  suffix?: string;
  label?: string;
}

/** Ação declarada no cartão; dispara pelo mesmo (itemAction) do menu. */
export interface KanbanCardAction {
  id: string;
  label: string;
  icon?: string;
  tone?: KanbanTone;
  /** Mostra a ação só quando o item está na coluna/lane indicada. */
  when?: { column?: string | string[]; lane?: string | string[] };
}

interface BlockBase {
  /** Classes CSS extras do host (string ou lista) — combinadas às base. */
  class?: string | string[];
  /** Rótulo curto antes do valor (ex.: "criado em"). */
  label?: string;
}

interface FieldBlockBase extends BlockBase {
  /** Campo do item lido por este bloco. */
  field: string;
  /** Oculta o bloco quando o campo está vazio/ausente (default true). */
  hideWhenEmpty?: boolean;
}

type DateStyle = 'short' | 'medium' | 'long' | 'full';
type TimeStyle = 'short' | 'medium';

/** Texto de um campo. `format` (opcional) aponta um formatador do registry
 * (`format:<nome>`) para casos que fogem dos blocos estruturados. */
export interface TextBlock extends FieldBlockBase {
  type: 'text';
  variant?: 'title' | 'subtitle' | 'body' | 'caption' | 'highlight';
  prefix?: string;
  suffix?: string;
  format?: string;
  /** Nº máximo de linhas antes de truncar com reticências. */
  clamp?: number;
}

/** Número formatado via Intl (decimal/moeda/percentual). */
export interface NumberBlock extends FieldBlockBase {
  type: 'number';
  variant?: 'body' | 'highlight';
  style?: 'decimal' | 'currency' | 'percent';
  /** Código ISO da moeda quando style='currency' (ex.: 'BRL'). */
  currency?: string;
  decimals?: number;
  prefix?: string;
  suffix?: string;
}

/** Data formatada via Intl; `relative` → "há 4 horas". */
export interface DateBlock extends FieldBlockBase {
  type: 'date';
  dateStyle?: DateStyle;
  relative?: boolean;
}

/** Hora formatada via Intl. */
export interface TimeBlock extends FieldBlockBase {
  type: 'time';
  timeStyle?: TimeStyle;
}

/** Data + hora; `relative` tem precedência quando true. */
export interface DateTimeBlock extends FieldBlockBase {
  type: 'datetime';
  dateStyle?: DateStyle;
  timeStyle?: TimeStyle;
  relative?: boolean;
}

/** Imagem cujo src vem do campo. */
export interface ImageBlock extends FieldBlockBase {
  type: 'image';
  alt?: string;
  rounded?: boolean;
}

/** Chip/etiqueta; `map` estiliza por valor (label/tom/ícone). */
export interface TagBlock extends FieldBlockBase {
  type: 'tag';
  tone?: KanbanTone;
  map?: Record<string, KanbanValueStyle>;
}

/** Selo compacto (ícone + tom), tipicamente mapeado por valor. */
export interface BadgeBlock extends FieldBlockBase {
  type: 'badge';
  icon?: string;
  tone?: KanbanTone;
  map?: Record<string, KanbanValueStyle>;
  /** Mostra o texto ao lado do ícone (default false). */
  showText?: boolean;
}

/** Ícone estático (não lê campo) do registry. */
export interface IconBlock extends BlockBase {
  type: 'icon';
  icon: string;
  tone?: KanbanTone;
}

/** Avatar (foto ou iniciais) + nome opcional. */
export interface AvatarBlock extends BlockBase {
  type: 'avatar';
  nameField?: string;
  photoField?: string;
  hideWhenEmpty?: boolean;
}

/** Lista inline de fatos (campo + ícone). */
export interface FactsBlock extends BlockBase {
  type: 'facts';
  items: KanbanFact[];
}

/**
 * ENTRIES do card (docs/02 §7): renderiza `card[field]: KanbanEntry[]` como
 * itens internos com capacidades configuráveis — nada de regra de domínio.
 */
export interface ItemsBlock extends FieldBlockBase {
  type: 'items';
  /** Campo da entry exibido como rótulo (default 'label'). */
  labelField?: string;
  /** Campo booleano de conclusão — habilita 'check' e o progresso. */
  checkField?: string;
  /** Capacidades opt-in: 'check' (marcar/desmarcar via updateEntry),
   * 'reorder' (arrastar dentro do card via moveEntry), 'move-across'
   * (arrastar entre CARDS — listas do mesmo field se conectam; implica
   * 'reorder'), 'action' (botões por entry → (entryAction)).
   * Default: só exibição. */
  capabilities?: Array<'check' | 'reorder' | 'move-across' | 'action'>;
  /** Ações por entry (exige capability 'action'). */
  actions?: KanbanCardAction[];
  /** Mostra "N/M" + barra de progresso (exige checkField). */
  showProgress?: boolean;
  /** Exibe só as N primeiras entries (indicador "+k" para o resto). */
  maxVisible?: number;
}

/** Faixa de alerta (a faixa amarela "Sem resposta há…" da referência). */
export interface AlertBlock extends FieldBlockBase {
  type: 'alert';
  tone?: KanbanTone;
  icon?: string;
}

/** Barra de progresso (0..max). */
export interface ProgressBlock extends FieldBlockBase {
  type: 'progress';
  max?: number;
  tone?: KanbanTone;
}

/** Divisor horizontal (não lê campo). */
export interface DividerBlock extends BlockBase {
  type: 'divider';
}

/** Botões de ação no rodapé do cartão. */
export interface ActionsBlock extends BlockBase {
  type: 'actions';
  items: KanbanCardAction[];
}

/** Container horizontal para compor blocos lado a lado. */
export interface RowBlock extends BlockBase {
  type: 'row';
  blocks: KanbanBlock[];
  align?: 'start' | 'center' | 'end' | 'between';
  wrap?: boolean;
}

/** Escape hatch leve: renderer registrado (`renderer:<nome>`) que devolve
 * conteúdo do host. Para UI pesada, prefira o <ng-template mosKanbanCard>. */
export interface CustomBlock extends BlockBase {
  type: 'custom';
  renderer: string;
}

/** União discriminada de todos os blocos. */
export type KanbanBlock =
  | TextBlock
  | NumberBlock
  | DateBlock
  | TimeBlock
  | DateTimeBlock
  | ImageBlock
  | TagBlock
  | BadgeBlock
  | IconBlock
  | AvatarBlock
  | FactsBlock
  | ItemsBlock
  | AlertBlock
  | ProgressBlock
  | DividerBlock
  | ActionsBlock
  | RowBlock
  | CustomBlock;

export type KanbanBlockType = KanbanBlock['type'];

/** Configuração do cartão: a árvore de blocos. */
export interface KanbanCardConfig {
  blocks: KanbanBlock[];
  /** true = o card só arrasta pela ALÇA ⠿ (recomendado quando o cartão tem
   * muito conteúdo interativo, ex.: bloco items). Default: corpo inteiro
   * com guarda de interativos. */
  dragHandle?: boolean;
}

/** Todos os tipos de bloco conhecidos (usado pela validação). */
export const KANBAN_BLOCK_TYPES: readonly KanbanBlockType[] = [
  'text',
  'number',
  'date',
  'time',
  'datetime',
  'image',
  'tag',
  'badge',
  'icon',
  'avatar',
  'facts',
  'items',
  'alert',
  'progress',
  'divider',
  'actions',
  'row',
  'custom',
];

/** Blocos que leem um campo obrigatório do item. */
const FIELD_BLOCKS: ReadonlySet<KanbanBlockType> = new Set([
  'text',
  'number',
  'date',
  'time',
  'datetime',
  'image',
  'tag',
  'badge',
  'items',
  'alert',
  'progress',
]);

export function isFieldBlock(type: KanbanBlockType): boolean {
  return FIELD_BLOCKS.has(type);
}
