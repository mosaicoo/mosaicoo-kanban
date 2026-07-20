/**
 * Contrato de persistência do board (esqueleto F0; tipagem definitiva na F4,
 * sobre o modelo do core).
 *
 * O host entrega o adapter JÁ contextualizado (URL/chaves do tenant corrente,
 * quando aplicável) — a lib não conhece tenant nem autenticação.
 */
export interface KanbanDataAdapter {
  /** Carrega a configuração e os itens do board. */
  load(): Promise<unknown>;

  /** Persiste uma mudança aplicada localmente (fluxo otimista com rollback). */
  persist(change: unknown): Promise<void>;

  /**
   * Tempo real (opcional): o adapter chama `push` a cada evento remoto;
   * retorna a função de desinscrição.
   */
  connect?(push: (remoteEvent: unknown) => void): () => void;
}
