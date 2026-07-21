/**
 * @mosaicoo/kanban/designer — tela OPT-IN de design do board.
 *
 * Entry point ISOLADO: só quem importa daqui paga por @angular/material e
 * @angular/forms (peers opcionais). O runtime (ui/adapters/core) não depende
 * de nada deste entry point.
 */
export { MosKanbanDesigner } from './lib/mos-kanban-designer';
export { DesignerStore } from './lib/designer-store';
export type { KanbanDesignFile, KanbanDesignTheme } from './lib/designer-store';
export { BLOCK_FIELDS, BLOCK_TYPE_LABELS, TOKEN_GROUPS } from './lib/design-meta';
export type { BlockFieldDef, FieldKind, TokenDef, TokenGroup } from './lib/design-meta';
