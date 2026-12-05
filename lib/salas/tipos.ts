import type { PalpiteEntrada, Partida, TipoEvento } from "../jogo/tipos";
import type { VisaoPartida } from "../jogo/visao";

export type FaseSala = "lobby" | "jogando" | "encerrada";

export type JogadorSala = {
  id: string; // público: aparece para todos
  apelido: string;
  tokenHash: string; // SHA-256 do token secreto (o token em si nunca é guardado)
  entrouEm: number;
  saiu: boolean;
};

/** Um item do "diário de bordo" da sala. `seq` cresce sempre; `para` (se existir) restringe o destinatário. */
export type EventoSala = {
  seq: number;
  tipo: TipoEvento;
  para?: string;
  dados: Record<string, unknown>;
  em: number;
};

/** O documento que fica no MongoDB: uma sala inteira = um documento. */
export type SalaDoc = {
  _id: string; // código da sala, ex.: "K7QF2"
  versao: number; // controle de concorrência otimista (ver RepositorioSalas.salvar)
  fase: FaseSala;
  capacidade: 3 | 4;
  senha?: { sal: string; hash: string };
  jogadores: JogadorSala[];
  partida?: Partida;
  eventos: EventoSala[];
  proximoSeq: number;
  ultimoStatus: string;
  criadaEm: number;
  expiraEm: Date; // índice TTL do MongoDB apaga a sala depois dessa data
};

export type ResumoSala = {
  codigo: string;
  jogadores: number;
  capacidade: number;
  temSenha: boolean;
  criadaEm: number;
};

/** O que o cliente recebe: tudo o que ESTE jogador pode saber sobre a sala. */
export type VisaoSala = {
  codigo: string;
  versao: number; // o cliente descarta fotos mais antigas que a que já mostra
  fase: FaseSala;
  capacidade: number;
  temSenha: boolean;
  euId: string;
  jogadores: { id: string; apelido: string; euMesmo: boolean; saiu: boolean }[];
  partida: VisaoPartida | null;
  status: string;
};

export type Acao =
  | { tipo: "montar"; palpite: PalpiteEntrada } // anuncia o palpite a todos (ainda sem perguntar a ninguém)
  | { tipo: "perguntar"; palpite?: PalpiteEntrada; alvo: string }
  | { tipo: "responder"; carta: string }
  | { tipo: "confirmar" }
  | { tipo: "acusar" }
  | { tipo: "cancelar" };

export type Credenciais = { codigo: string; jogadorId: string; token: string };
