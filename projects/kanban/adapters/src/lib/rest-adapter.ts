import { BoardConfig } from '@mosaicoo/kanban/core';

import { KanbanChange, KanbanDataAdapter } from './data-adapter';

export interface RestAdapterOptions {
  /** GET daqui deve devolver um BoardConfig (JSON). */
  loadUrl: string;
  /** POST para cá recebe o KanbanChange (JSON). */
  persistUrl: string;
  /** Headers extras (ex.: Authorization) — o host entrega prontos. */
  headers?: Record<string, string>;
  /** Injetável para testes/ambientes sem fetch global. */
  fetchImpl?: typeof fetch;
}

/**
 * Adapter REST de referência — ESQUELETO documentado (docs/01 §7): dois
 * endpoints, payloads JSON diretos. Casos reais tendem a envolver mapeamento
 * de DTOs, autenticação e retry — faça um adapter próprio usando este como
 * molde. Tempo real (connect) fica com o host: WebSocket/SSE são específicos
 * demais para uma referência genérica; veja LocalStorageKanbanAdapter para o
 * formato do push.
 */
export class RestKanbanAdapter implements KanbanDataAdapter {
  constructor(private readonly options: RestAdapterOptions) {}

  async load(): Promise<BoardConfig> {
    const response = await this.doFetch(this.options.loadUrl, { method: 'GET' });
    if (!response.ok) throw new Error(`load falhou: HTTP ${response.status}`);
    return (await response.json()) as BoardConfig;
  }

  async persist(change: KanbanChange): Promise<void> {
    const response = await this.doFetch(this.options.persistUrl, {
      method: 'POST',
      body: JSON.stringify(change),
    });
    if (!response.ok) throw new Error(`persist falhou: HTTP ${response.status}`);
  }

  private doFetch(url: string, init: RequestInit): Promise<Response> {
    const fetchImpl = this.options.fetchImpl ?? fetch;
    return fetchImpl(url, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...this.options.headers },
    });
  }
}
