import { CodigoDuplicado, type RepositorioSalas } from "./repositorio";
import type { ResumoSala, SalaDoc } from "./tipos";

/**
 * Salas guardadas num Map. Serve para testes e para `npm run dev` sem MongoDB.
 * NÃO serve na Vercel: lá cada requisição pode cair numa instância diferente, cada uma com o seu Map.
 * Mantém a mesma semântica do MongoDB (cópias na entrada e na saída; versão para compare-and-set).
 */
export class RepositorioMemoria implements RepositorioSalas {
  private readonly salas = new Map<string, SalaDoc>();
  private readonly agora: () => number;

  /** `agora` é injetável para os testes usarem o mesmo relógio falso do serviço. */
  constructor(agora: () => number = Date.now) {
    this.agora = agora;
  }

  async criar(sala: SalaDoc): Promise<void> {
    this.limparExpiradas();
    if (this.salas.has(sala._id)) throw new CodigoDuplicado(sala._id);
    this.salas.set(sala._id, structuredClone(sala));
  }

  async buscar(codigo: string): Promise<SalaDoc | null> {
    const sala = this.salas.get(codigo);
    return sala ? structuredClone(sala) : null;
  }

  async versao(codigo: string): Promise<number | null> {
    return this.salas.get(codigo)?.versao ?? null;
  }

  async salvar(sala: SalaDoc, versaoEsperada: number): Promise<boolean> {
    const atual = this.salas.get(sala._id);
    if (!atual || atual.versao !== versaoEsperada) return false;
    sala.versao = versaoEsperada + 1;
    this.salas.set(sala._id, structuredClone(sala));
    return true;
  }

  async listarAbertas(limite: number): Promise<ResumoSala[]> {
    this.limparExpiradas();
    return [...this.salas.values()]
      .filter((s) => s.fase === "lobby")
      .sort((a, b) => b.criadaEm - a.criadaEm)
      .slice(0, limite)
      .map((s) => ({
        codigo: s._id,
        jogadores: s.jogadores.length,
        capacidade: s.capacidade,
        temSenha: Boolean(s.senha),
        criadaEm: s.criadaEm,
      }));
  }

  async remover(codigo: string): Promise<void> {
    this.salas.delete(codigo);
  }

  /** O MongoDB apaga salas vencidas sozinho (índice TTL); aqui fazemos o equivalente. */
  private limparExpiradas() {
    const agora = this.agora();
    for (const [codigo, sala] of this.salas) {
      if (sala.expiraEm.getTime() < agora) this.salas.delete(codigo);
    }
  }
}
