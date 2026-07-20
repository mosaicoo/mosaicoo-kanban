/**
 * Registro nomeado de código custom (docs/01 §4): a config serializável
 * referencia funções por NOME ('rule:berco-livre', 'filter:atrasados'…) e o
 * host registra as implementações aqui, uma vez.
 *
 * É uma INSTÂNCIA (injetada em createBoard), nunca um singleton de módulo —
 * higiene de instância (docs/01 §8).
 */
export class KanbanRegistry {
  private readonly entries = new Map<string, unknown>();

  register(name: string, value: unknown): this {
    if (!name) throw new Error('KanbanRegistry: nome vazio');
    this.entries.set(name, value);
    return this;
  }

  get<T>(name: string): T | undefined {
    return this.entries.get(name) as T | undefined;
  }

  has(name: string): boolean {
    return this.entries.has(name);
  }

  names(): string[] {
    return [...this.entries.keys()];
  }
}
