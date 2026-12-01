// Tipos do domínio do jogo. Nada aqui depende de Next, React ou banco de dados.

export type TipoCarta = "local" | "arma" | "pessoa";

/** Carta como o SERVIDOR enxerga: só nome e tipo. (O `place` do front é estado de interface.) */
export type Carta = { name: string; type: TipoCarta };

export type Crime = { local: Carta; arma: Carta; pessoa: Carta };

/** Um palpite tem o mesmo formato do crime: um local, uma arma e uma pessoa. */
export type Palpite = Crime;

/** O que o cliente envia: só os NOMES das cartas. O servidor procura e valida as cartas. */
export type PalpiteEntrada = { local: string; arma: string; pessoa: string };

export type JogadorPartida = {
  id: string;
  apelido: string;
  eliminado: boolean; // acusou errado: não joga mais, mas continua respondendo perguntas
  saiu: boolean; // abandonou a partida: o servidor responde por ele
};

/**
 * Máquina de estados de UM turno. Só existe uma etapa por vez, e cada ação
 * do jogo só é aceita em uma etapa específica (isso é o que impede jogadas fora de hora).
 *
 *   palpite ──perguntar──▶ perguntando ──perguntar──▶ respondendo ──responder──▶ confirmando ──confirmar──▶ (próxima vez)
 *                              │  ▲                        │ (alvo sem cartas: resposta automática,
 *                              │  └────────────────────────┘  volta para "perguntando")
 *                              └─ todos consultados e ninguém tem ──▶ acusar | cancelar
 */
export type Turno =
  | { etapa: "palpite" } // a vez começou: o jogador ainda vai montar o palpite
  | { etapa: "perguntando"; palpite: Palpite; consultados: string[] }
  | { etapa: "respondendo"; palpite: Palpite; consultados: string[]; alvo: string; opcoes: string[] }
  | { etapa: "confirmando"; palpite: Palpite; consultados: string[]; alvo: string; carta: Carta }
  | { etapa: "fim" };

export type MotivoFim = "acusacao-correta" | "todos-eliminados" | "demais-sairam";

export type Partida = {
  crime: Crime; // SEGREDO até o fim
  maos: Record<string, Carta[]>; // SEGREDO: cada jogador só vê a própria
  excedentes: Carta[]; // públicas: vão para todos
  jogadores: JogadorPartida[]; // na ordem de jogo
  vez: string; // id de quem joga agora
  turno: Turno;
  fim?: { vencedor: string | null; motivo: MotivoFim };
};

/** Tipos de evento que o servidor publica para os clientes. */
export type TipoEvento = "status" | "sua-vez" | "pergunta" | "resposta" | "fim";

/** `para` ausente = todos os jogadores; `para` = id do único destinatário. */
export type EventoNovo = { tipo: TipoEvento; para?: string; dados: Record<string, unknown> };
