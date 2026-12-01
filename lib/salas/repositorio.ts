import type { ResumoSala, SalaDoc } from "./tipos";

/** Lançado quando já existe uma sala com esse código (o serviço sorteia outro e tenta de novo). */
export class CodigoDuplicado extends Error {
  constructor(codigo: string) {
    super(`Já existe uma sala com o código ${codigo}.`);
    this.name = "CodigoDuplicado";
  }
}

/**
 * O contrato de armazenamento. O serviço só conhece esta interface;
 * por trás dela pode estar o MongoDB (produção) ou um Map em memória (testes e desenvolvimento).
 */
export interface RepositorioSalas {
  /** Insere uma sala nova. Lança CodigoDuplicado se o código já existir. */
  criar(sala: SalaDoc): Promise<void>;

  /** Devolve uma CÓPIA da sala (alterá-la não altera o que está guardado) ou null. */
  buscar(codigo: string): Promise<SalaDoc | null>;

  /** Só o número da versão: leitura barata, usada pelo stream de eventos para saber se algo mudou. */
  versao(codigo: string): Promise<number | null>;

  /**
   * Grava SOMENTE se a sala ainda estiver na versão `versaoEsperada` (compare-and-set).
   * Se gravou: devolve true e deixa `sala.versao = versaoEsperada + 1`.
   * Se outra requisição gravou antes: devolve false e não grava nada (quem chamou lê de novo e tenta de novo).
   */
  salvar(sala: SalaDoc, versaoEsperada: number): Promise<boolean>;

  /** Salas em fase "lobby", das mais novas para as mais antigas. */
  listarAbertas(limite: number): Promise<ResumoSala[]>;

  remover(codigo: string): Promise<void>;
}
