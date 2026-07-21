/**
 * Guard-rail da superfície pública (modelo do @mosaicoo/svg-engine).
 *
 * Congela os exports RUNTIME de cada entry point. Se este teste quebrou,
 * a API pública mudou: ou é intencional (atualize o snapshot abaixo no MESMO
 * commit, e trate o semver na release) ou é vazamento acidental (corrija).
 *
 * Exports type-only (interfaces/types) não aparecem em runtime — só classes,
 * funções e constantes entram nos snapshots.
 */
import { describe, expect, it } from 'vitest';

import * as root from '@mosaicoo/kanban';
import * as adapters from '@mosaicoo/kanban/adapters';
import * as core from '@mosaicoo/kanban/core';
import * as designer from '@mosaicoo/kanban/designer';
import * as ui from '@mosaicoo/kanban/ui';

const surface = (mod: object) => Object.keys(mod).sort();

describe('superfície pública de @mosaicoo/kanban', () => {
  it('core (headless)', () => {
    expect(surface(core)).toEqual([
      'KANBAN_BLOCK_TYPES',
      'KanbanBoard',
      'KanbanRegistry',
      'MKB_VERSION',
      'MOVE_REASONS',
      'createBoard',
      'entriesOf',
      'isFieldBlock',
      'validateConfig',
    ]);
  });

  it('ui', () => {
    expect(surface(ui)).toEqual([
      'DragCancelFlag',
      'MosKanbanBoard',
      'MosKanbanCard',
      'MosKanbanCardBlocks',
      'MosKanbanCardDef',
      'MosKanbanCell',
      'MosKanbanColumn',
      'canEnterCell',
      'cellListId',
      'entriesListId',
      'executeDrop',
      'formatDate',
      'formatNumber',
      'formatRelative',
      'formatText',
      'initials',
      'resolveDropIndex',
      'resolveIcon',
    ]);
  });

  it('designer (opt-in)', () => {
    expect(surface(designer)).toEqual([
      'BLOCK_FIELDS',
      'BLOCK_TYPE_LABELS',
      'DesignerStore',
      'MosKanbanDesigner',
      'TOKEN_GROUPS',
    ]);
  });

  it('adapters', () => {
    expect(surface(adapters)).toEqual([
      'LocalStorageKanbanAdapter',
      'MemoryKanbanAdapter',
      'RestKanbanAdapter',
      'bindAdapter',
      'loadBoard',
    ]);
  });

  it('entry primário = core + ui', () => {
    expect(surface(root)).toEqual([...surface(core), ...surface(ui)].sort());
  });
});
