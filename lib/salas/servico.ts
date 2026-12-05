// Casos de uso do sistema de salas. Orquestra: repositório (MongoDB) + motor do jogo + credenciais.
// Ele não conhece HTTP: as rotas chamam estes métodos e traduzem erros em respostas.

import { ErroApp } from "../erros";
import {
  acusar,
  cancelar,
  confirmar,
  criarPartida,
  montar,
  perguntar,
  responder,
  sairDaPartida,
  type Resultado,
} from "../jogo/motor";
import { rngSeguro, type Rng } from "../jogo/rng";
import type { EventoNovo } from "../jogo/tipos";
import { visaoDaPartida } from "../jogo/visao";
import { CodigoDuplicado, type RepositorioSalas } from "./repositorio";
import {
  conferirSenha,
  criarSenha,
  gerarCodigo,
  gerarId,
  gerarToken,
  hashToken,
  iguais,
} from "./seguranca";
import type { Acao, Credenciais, EventoSala, JogadorSala, ResumoSala, SalaDoc, VisaoSala } from "./tipos";

/** Regra assumida: qualquer sala (de 3 ou de 4) pode começar a partir de 3 jogadores. */
export const MIN_PARA_INICIAR = 3;

const TTL_MS = 6 * 60 * 60 * 1000; // a sala some 6 h depois da última atividade
const MAX_EVENTOS = 80; // o "diário" guarda só os últimos eventos
const MAX_TENTATIVAS = 8; // quantas vezes repetimos uma gravação que perdeu a corrida

export type Dependencias = {
  agora: () => number;
  rng: Rng;
  gerarCodigo: () => string;
  gerarToken: () => string;
  gerarId: () => string;
};

const PADRAO: Dependencias = { agora: Date.now, rng: rngSeguro, gerarCodigo, gerarToken, gerarId };

const status = (texto: string): EventoNovo => ({ tipo: "status", dados: { texto } });
const normalizarCodigo = (c: unknown) => (typeof c === "string" ? c.trim().toUpperCase() : "");

function validarApelido(x: unknown): string {
  const apelido = typeof x === "string" ? x.trim().replace(/\s+/g, " ") : "";
  const temControle = [...apelido].some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127);
  if (apelido.length < 1 || apelido.length > 20 || temControle) {
    throw new ErroApp("requisicao-invalida", "O apelido deve ter de 1 a 20 caracteres.");
  }
  return apelido;
}

function validarSenhaOpcional(x: unknown): string | undefined {
  if (x === undefined || x === null || x === "") return undefined;
  if (typeof x !== "string" || x.length > 64) {
    throw new ErroApp("requisicao-invalida", "A senha deve ter até 64 caracteres.");
  }
  return x;
}

/** O que UM jogador pode ver da sala (a mão dos outros e o crime nunca saem daqui). */
export function montarVisao(sala: SalaDoc, euId: string): VisaoSala {
  return {
    codigo: sala._id,
    versao: sala.versao,
    fase: sala.fase,
    capacidade: sala.capacidade,
    temSenha: Boolean(sala.senha),
    euId,
    jogadores: sala.jogadores.map((j) => ({ id: j.id, apelido: j.apelido, euMesmo: j.id === euId, saiu: j.saiu })),
    partida: sala.partida ? visaoDaPartida(sala.partida, euId) : null,
    status: sala.ultimoStatus,
  };
}

export class ServicoSalas {
  private readonly repo: RepositorioSalas;
  private readonly deps: Dependencias;

  constructor(repo: RepositorioSalas, deps: Partial<Dependencias> = {}) {
    this.repo = repo;
    this.deps = { ...PADRAO, ...deps };
  }

  // ---------------------------------------------------------------- salas

  async criarSala(entrada: { apelido: unknown; capacidade: unknown; senha?: unknown }): Promise<Credenciais> {
    const apelido = validarApelido(entrada.apelido);
    if (entrada.capacidade !== 3 && entrada.capacidade !== 4) {
      throw new ErroApp("requisicao-invalida", "A sala precisa ser de 3 ou de 4 jogadores.");
    }
    const senha = validarSenhaOpcional(entrada.senha);
    const agora = this.deps.agora();
    const token = this.deps.gerarToken();
    const jogadorId = this.deps.gerarId();

    for (let tentativa = 0; tentativa < 10; tentativa++) {
      const codigo = this.deps.gerarCodigo();
      const sala: SalaDoc = {
        _id: codigo,
        versao: 1,
        fase: "lobby",
        capacidade: entrada.capacidade,
        jogadores: [{ id: jogadorId, apelido, tokenHash: hashToken(token), entrouEm: agora, saiu: false }],
        eventos: [],
        proximoSeq: 1,
        ultimoStatus: "",
        criadaEm: agora,
        expiraEm: new Date(agora + TTL_MS),
      };
      if (senha) sala.senha = await criarSenha(senha);
      this.publicar(sala, [status(`${apelido} criou a sala.`)]);
      try {
        await this.repo.criar(sala);
        return { codigo, jogadorId, token };
      } catch (erro) {
        if (!(erro instanceof CodigoDuplicado)) throw erro; // código repetido: sorteia outro
      }
    }
    throw new ErroApp("conflito", "Não foi possível gerar um código de sala. Tente de novo.");
  }

  async listarAbertas(): Promise<ResumoSala[]> {
    const salas = await this.repo.listarAbertas(30);
    return salas.filter((s) => s.jogadores < s.capacidade);
  }

  async entrar(codigo: string, entrada: { apelido: unknown; senha?: unknown }): Promise<Credenciais> {
    const id = normalizarCodigo(codigo);
    const apelido = validarApelido(entrada.apelido);
    const existente = await this.repo.buscar(id);
    if (!existente) throw new ErroApp("sala-nao-encontrada", "Sala não encontrada.");
    if (existente.senha && !(await conferirSenha(entrada.senha, existente.senha))) {
      throw new ErroApp("senha-incorreta", "Senha incorreta.");
    }

    const token = this.deps.gerarToken();
    const jogadorId = this.deps.gerarId();
    await this.transacao(id, (sala) => {
      // As regras são conferidas DENTRO da transação, na versão mais nova da sala.
      if (sala.fase !== "lobby") {
        throw new ErroApp("partida-em-andamento", "Não é possível entrar: a partida já começou.");
      }
      if (sala.jogadores.length >= sala.capacidade) throw new ErroApp("sala-cheia", "A sala está cheia.");
      if (sala.jogadores.some((j) => j.apelido.toLowerCase() === apelido.toLowerCase())) {
        throw new ErroApp("apelido-em-uso", "Já existe alguém com esse apelido na sala.");
      }
      sala.jogadores.push({
        id: jogadorId,
        apelido,
        tokenHash: hashToken(token),
        entrouEm: this.deps.agora(),
        saiu: false,
      });
      this.publicar(sala, [status(`${apelido} entrou na sala.`)]);
    });
    return { codigo: id, jogadorId, token };
  }

  async sair(codigo: string, token: unknown): Promise<void> {
    const id = normalizarCodigo(codigo);
    const { resultado: vazia } = await this.transacao(id, (sala) => {
      const eu = this.autenticar(sala, token);
      if (sala.fase === "lobby") {
        sala.jogadores = sala.jogadores.filter((j) => j.id !== eu.id);
        this.publicar(sala, [status(`${eu.apelido} saiu da sala.`)]);
        return sala.jogadores.length === 0;
      }
      eu.saiu = true;
      if (sala.fase === "jogando" && sala.partida) this.aplicar(sala, sairDaPartida(sala.partida, eu.id));
      return false;
    });
    if (vazia) await this.repo.remover(id); // ninguém sobrou no lobby: apaga a sala
  }

  async iniciar(codigo: string, token: unknown): Promise<VisaoSala> {
    const { sala, resultado: euId } = await this.transacao(codigo, (sala) => {
      const eu = this.autenticar(sala, token);
      if (sala.fase !== "lobby") throw new ErroApp("partida-em-andamento", "A partida já começou.");
      if (sala.jogadores.length < MIN_PARA_INICIAR) {
        throw new ErroApp("poucos-jogadores", `São necessários pelo menos ${MIN_PARA_INICIAR} jogadores.`);
      }
      const inicio = criarPartida(
        sala.jogadores.map((j) => ({ id: j.id, apelido: j.apelido })),
        this.deps.rng,
      );
      sala.fase = "jogando";
      this.aplicar(sala, inicio);
      return eu.id;
    });
    return montarVisao(sala, euId);
  }

  // ---------------------------------------------------------------- jogadas

  async agir(codigo: string, token: unknown, acao: Acao): Promise<VisaoSala> {
    const { sala, resultado: euId } = await this.transacao(codigo, (sala) => {
      const eu = this.autenticar(sala, token);
      if (sala.fase === "lobby" || !sala.partida) {
        throw new ErroApp("partida-nao-iniciada", "A partida ainda não começou.");
      }
      if (sala.fase === "encerrada") throw new ErroApp("etapa-invalida", "A partida já terminou.");

      const p = sala.partida;
      let r: Resultado;
      switch (acao.tipo) {
        case "montar":
          r = montar(p, eu.id, acao.palpite);
          break;
        case "perguntar":
          r = perguntar(p, eu.id, acao.palpite, acao.alvo);
          break;
        case "responder":
          r = responder(p, eu.id, acao.carta);
          break;
        case "confirmar":
          r = confirmar(p, eu.id);
          break;
        case "acusar":
          r = acusar(p, eu.id);
          break;
        case "cancelar":
          r = cancelar(p, eu.id);
          break;
        default:
          throw new ErroApp("requisicao-invalida", "Ação desconhecida.");
      }
      this.aplicar(sala, r);
      return eu.id;
    });
    return montarVisao(sala, euId);
  }

  // ---------------------------------------------------------------- leitura (usada pelo stream SSE)

  /** Versão atual da sala (barato). `null` = a sala não existe mais. */
  versaoAtual(codigo: string): Promise<number | null> {
    return this.repo.versao(normalizarCodigo(codigo));
  }

  /**
   * Foto da sala para UM jogador: a visão completa + os eventos que ele ainda não recebeu.
   * `desdeSeq` é o último evento que o cliente já viu (cabeçalho Last-Event-ID);
   * sem ele, nenhum evento antigo é reenviado (a visão já traz o estado atual).
   */
  async instantaneo(codigo: string, token: unknown, desdeSeq?: number) {
    const sala = await this.repo.buscar(normalizarCodigo(codigo));
    if (!sala) throw new ErroApp("sala-nao-encontrada", "Sala não encontrada.");
    const eu = this.autenticar(sala, token);
    const seqMaximo = sala.proximoSeq - 1;
    const limite = desdeSeq ?? seqMaximo;
    const eventos = sala.eventos.filter((e) => e.seq > limite && (e.para === undefined || e.para === eu.id));
    return { versao: sala.versao, visao: montarVisao(sala, eu.id), eventos, seqMaximo };
  }

  // ---------------------------------------------------------------- internos

  /** Identifica o jogador pelo token secreto (comparando hashes em tempo constante). */
  private autenticar(sala: SalaDoc, token: unknown): JogadorSala {
    if (typeof token !== "string" || token.length === 0 || token.length > 200) {
      throw new ErroApp("nao-autenticado", "Sessão inválida.");
    }
    const hash = hashToken(token);
    const eu = sala.jogadores.find((j) => !j.saiu && iguais(j.tokenHash, hash));
    if (!eu) throw new ErroApp("nao-autenticado", "Sessão inválida para esta sala.");
    return eu;
  }

  /**
   * Lê → altera → grava com compare-and-set. Se outra requisição gravou no meio do caminho,
   * a gravação é recusada; então lemos a versão nova e REPETIMOS a regra (nada se perde).
   * `fn` pode lançar ErroApp: nesse caso nada é gravado.
   */
  private async transacao<T>(
    codigo: string,
    fn: (sala: SalaDoc) => T,
  ): Promise<{ sala: SalaDoc; resultado: T }> {
    const id = normalizarCodigo(codigo);
    for (let tentativa = 0; tentativa < MAX_TENTATIVAS; tentativa++) {
      const sala = await this.repo.buscar(id);
      if (!sala) throw new ErroApp("sala-nao-encontrada", "Sala não encontrada.");
      const lida = sala.versao;
      const resultado = fn(sala);
      sala.expiraEm = new Date(this.deps.agora() + TTL_MS);
      if (await this.repo.salvar(sala, lida)) return { sala, resultado };
    }
    throw new ErroApp("conflito", "A sala está muito movimentada; tente de novo.");
  }

  /** Aplica o resultado do motor: nova partida, novos eventos e, se acabou, fase "encerrada". */
  private aplicar(sala: SalaDoc, r: Resultado) {
    sala.partida = r.partida;
    this.publicar(sala, r.eventos);
    if (r.partida.turno.etapa === "fim") sala.fase = "encerrada";
  }

  /** Acrescenta eventos ao diário da sala (com número de sequência) e guarda o último texto de status. */
  private publicar(sala: SalaDoc, eventos: EventoNovo[]) {
    const agora = this.deps.agora();
    for (const e of eventos) {
      // Sem chaves `undefined`: o driver do MongoDB as gravaria como null.
      const evento: EventoSala = { seq: sala.proximoSeq++, tipo: e.tipo, dados: e.dados, em: agora };
      if (e.para !== undefined) evento.para = e.para;
      sala.eventos.push(evento);
      if (e.tipo === "status") sala.ultimoStatus = String(e.dados.texto);
    }
    if (sala.eventos.length > MAX_EVENTOS) sala.eventos.splice(0, sala.eventos.length - MAX_EVENTOS);
  }
}
