import { beforeEach, describe, expect, it } from 'vitest';

import { BoardConfig } from '@mosaicoo/kanban/core';

import { DesignerStore } from './designer-store';

const CONFIG: BoardConfig = {
  columns: ['a', 'b'],
  items: [{ id: 'x', column: 'a', title: 'X' }],
};

describe('DesignerStore', () => {
  let store: DesignerStore;

  beforeEach(() => {
    store = new DesignerStore();
    localStorage.clear();
  });

  it('nasce com config default válida e preview vivo', () => {
    expect(store.validation().valid).toBe(true);
    expect(store.previewBoard()).not.toBeNull();
    expect(store.previewBoard()!.columns().length).toBe(3);
  });

  it('update é imutável: cada mutação publica um clone', () => {
    const before = store.config();
    store.update((d) => (d.readOnly = true));
    expect(store.config()).not.toBe(before);
    expect(before.readOnly).toBeUndefined();
    expect(store.config().readOnly).toBe(true);
  });

  it('config inválida NÃO derruba o preview (mantém a última boa)', () => {
    const good = store.previewBoard();
    store.update((d) => ((d as unknown as Record<string, unknown>)['columns'] = []));
    expect(store.validation().valid).toBe(false);
    expect(store.previewBoard()).toBe(good);
  });

  it('load canonicaliza o açúcar de eixo (array → objeto com groups)', () => {
    store.load(CONFIG);
    const axis = store.config().columns;
    expect(Array.isArray(axis)).toBe(false);
    expect(store.columnsAxis().groups).toEqual([{ id: 'a' }, { id: 'b' }]);
  });

  it('import aceita BoardConfig cru e KanbanDesignFile', () => {
    expect(store.import(JSON.stringify(CONFIG)).ok).toBe(true);
    expect(store.columnsAxis().groups?.length).toBe(2);

    const file = { version: 1, config: CONFIG, theme: { '--mkb-card-gap': '4px' } };
    expect(store.import(JSON.stringify(file)).ok).toBe(true);
    expect(store.theme()).toEqual({ '--mkb-card-gap': '4px' });
  });

  it('design file manda no tema; config pura preserva o tema atual', () => {
    store.setToken('--mkb-accent', '#ff0000');

    // design SEM theme = tema no padrão → zera os tokens em edição
    store.import(JSON.stringify({ version: 1, config: CONFIG }));
    expect(store.theme()).toEqual({});

    // config pura só traz estrutura → mantém o tema
    store.setToken('--mkb-accent', '#00ff00');
    store.import(JSON.stringify(CONFIG));
    expect(store.theme()).toEqual({ '--mkb-accent': '#00ff00' });
  });

  it('import inválido devolve erros SEM tocar no estado', () => {
    const before = store.config();
    const bad = store.import('{"columns": []}');
    expect(bad.ok).toBe(false);
    expect(bad.errors.length).toBeGreaterThan(0);
    expect(store.config()).toBe(before);

    const naoJson = store.import('nem json');
    expect(naoJson.ok).toBe(false);
    expect(naoJson.errors[0]!.message).toContain('JSON inválido');
  });

  it('tema: só tokens alterados; voltar ao default remove', () => {
    store.setToken('--mkb-card-gap', '4px');
    expect(store.theme()).toEqual({ '--mkb-card-gap': '4px' });
    expect(store.themeStyle()).toBe('--mkb-card-gap: 4px');

    store.setToken('--mkb-card-gap', '8px'); // default de fábrica
    expect(store.theme()).toEqual({});
    expect(store.exportThemeCss()).toBe('');
  });

  it('exportThemeCss gera :root só com o que mudou', () => {
    store.setToken('--mkb-accent', '#ff0000');
    const css = store.exportThemeCss();
    expect(css).toContain(':root {');
    expect(css).toContain('--mkb-accent: #ff0000;');
    expect(css).not.toContain('--mkb-card-gap');
  });

  it('exportDesignJson round-trippa config + tema', () => {
    store.load(CONFIG, { '--mkb-accent': '#123456' });
    const other = new DesignerStore();
    expect(other.import(store.exportDesignJson()).ok).toBe(true);
    expect(other.theme()).toEqual({ '--mkb-accent': '#123456' });
    expect(other.exportConfigJson()).toBe(store.exportConfigJson());
    other.destroy();
  });

  it('rascunho: save/load/clear em localStorage', () => {
    store.load(CONFIG, { '--mkb-accent': '#123456' });
    store.saveDraft('mkb-test-draft');

    const other = new DesignerStore();
    expect(other.loadDraft('mkb-test-draft')).toBe(true);
    expect(other.theme()).toEqual({ '--mkb-accent': '#123456' });
    other.destroy();

    store.clearDraft('mkb-test-draft');
    expect(localStorage.getItem('mkb-test-draft')).toBeNull();
  });
});
