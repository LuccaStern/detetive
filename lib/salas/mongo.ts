import { CodigoDuplicado, type RepositorioSalas } from "./repositorio";
import type { ResumoSala, SalaDoc } from "./tipos";

/**
 * Só o que usamos de uma `Collection` do driver `mongodb`. Declarar o mínimo permite testar este
 * adaptador com uma coleção falsa (sem servidor MongoDB) e deixa claro quais operações o jogo precisa.
 */
export type ColecaoMinima = {
  insertOne(doc: object): Promise<unknown>;
  findOne(filtro: object, opcoes?: object): Promise<unknown>;
  replaceOne(filtro: object, doc: object): Promise<{ matchedCount: number }>;
  find(filtro: object, opcoes?: object): { toArray(): Promise<unknown[]> };
  deleteOne(filtro: object): Promise<unknown>;
  createIndex(especificacao: object, opcoes?: object): Promise<unknown>;
};

const CODIGO_CHAVE_DUPLICADA = 11000; // erro E11000 do MongoDB

export class RepositorioMongo implements RepositorioSalas {
  private readonly colecao: ColecaoMinima;
  private indices?: Promise<void>;

  constructor(colecao: ColecaoMinima) {
    this.colecao = colecao;
  }

  /** Cria os índices uma vez por instância (as chamadas seguintes reaproveitam a mesma promessa). */
  private pronto(): Promise<void> {
    this.indices ??= this.criarIndices().catch((erro) => {
      // Sem índice o jogo funciona (só fica mais lento / não apaga salas velhas): não derrubamos a requisição.
      console.warn("[detetive] não foi possível criar os índices do MongoDB:", erro);
    });
    return this.indices;
  }

  private async criarIndices() {
    // Apaga a sala quando `expiraEm` passa (o MongoDB confere a cada ~60 s).
    await this.colecao.createIndex({ expiraEm: 1 }, { expireAfterSeconds: 0 });
    // Acelera a listagem de salas abertas.
    await this.colecao.createIndex({ fase: 1, criadaEm: -1 });
  }

  async criar(sala: SalaDoc): Promise<void> {
    await this.pronto();
    try {
      await this.colecao.insertOne(sala);
    } catch (erro) {
      if ((erro as { code?: number }).code === CODIGO_CHAVE_DUPLICADA) throw new CodigoDuplicado(sala._id);
      throw erro;
    }
  }

  async buscar(codigo: string): Promise<SalaDoc | null> {
    return (await this.colecao.findOne({ _id: codigo })) as SalaDoc | null;
  }

  async versao(codigo: string): Promise<number | null> {
    const doc = (await this.colecao.findOne({ _id: codigo }, { projection: { versao: 1 } })) as {
      versao: number;
    } | null;
    return doc ? doc.versao : null;
  }

  async salvar(sala: SalaDoc, versaoEsperada: number): Promise<boolean> {
    const nova = { ...sala, versao: versaoEsperada + 1 };
    // O filtro inclui a versão: se outra requisição gravou antes, nada casa e matchedCount = 0.
    const resultado = await this.colecao.replaceOne({ _id: sala._id, versao: versaoEsperada }, nova);
    if (resultado.matchedCount !== 1) return false;
    sala.versao = nova.versao;
    return true;
  }

  async listarAbertas(limite: number): Promise<ResumoSala[]> {
    await this.pronto();
    const docs = (await this.colecao
      .find(
        { fase: "lobby" },
        {
          sort: { criadaEm: -1 },
          limit: limite,
          // Traz só o necessário: nada de tokenHash nem do histórico de eventos.
          projection: { capacidade: 1, criadaEm: 1, "jogadores.id": 1, "senha.sal": 1 },
        },
      )
      .toArray()) as Pick<SalaDoc, "_id" | "capacidade" | "criadaEm" | "jogadores" | "senha">[];
    return docs.map((d) => ({
      codigo: d._id,
      jogadores: d.jogadores.length,
      capacidade: d.capacidade,
      temSenha: Boolean(d.senha),
      criadaEm: d.criadaEm,
    }));
  }

  async remover(codigo: string): Promise<void> {
    await this.colecao.deleteOne({ _id: codigo });
  }
}
