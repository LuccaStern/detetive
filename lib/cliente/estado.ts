// Traduz a "visão" que o servidor envia para o formato que o front-end já usa
// (CardType, PalpiteType, PerguntaType). É uma função pura: não usa React, então dá para testar.

import type { CardType, PalpiteType, PerguntaType } from "../../types/types";
import ordernarCartas from "../../utils/ordernarCartas";
import type { Carta } from "../jogo/tipos";
import type { VisaoSala } from "../salas/tipos";

/** Os três espaços do palpite, na mesma ordem do servidor: local, arma, pessoa. */
export const TIPOS_DO_PALPITE = ["Local", "Arma", "Pessoa"] as const;

export type JogadorNaMesa = {
  id: string;
  apelido: string;
  eliminado: boolean;
  saiu: boolean;
  naVez: boolean;
  consultado: boolean;
  euMesmo: boolean;
};

export type EstadoDoJogo = {
  etapa: "palpite" | "perguntando" | "respondendo" | "confirmando" | "fim";
  minhaVez: boolean;
  euEliminado: boolean;
  jogadores: JogadorNaMesa[];
  /** Cartas que eu conheço: minha mão + as excedentes (o que antes vinha de /api/partida). */
  reveladas: CardType[];
  /**
   * O palpite deste turno (Local, Arma, Pessoa). É PÚBLICO: todos os jogadores o veem assim que
   * quem está na vez o monta, mesmo antes de perguntar a alguém. `null` = ainda não montado.
   */
  palpite: PalpiteType | null;
  /** De quem é o palpite (quem está na vez); `null` enquanto não há palpite. */
  autorDoPalpite: JogadorNaMesa | null;
  /** Já fiz a pergunta deste turno? */
  palpiteFeito: boolean;
  /** true = alguém mostrou uma carta; false = o último consultado não tinha; null = sem resposta ainda. */
  respostaDoPalpite: boolean | null;
  podeDecidir: boolean;
  /** Quem está sendo perguntado agora (público). */
  alvo: JogadorNaMesa | null;
  /** A pergunta que EU preciso responder (só existe para o jogador perguntado). */
  pergunta: PerguntaType | null;
  /** Nomes das cartas que posso mostrar em resposta (as "amarelas" do front). */
  opcoesResposta: string[];
  /** A carta que me mostraram, esperando o meu "Ok". */
  cartaRecebida: { de: JogadorNaMesa | null; carta: CardType } | null;
  fim: { vencedor: JogadorNaMesa | null; motivo: string; crime: CardType[] } | null;
};

const paraCard = (c: Carta, place: string): CardType => ({ name: c.name, type: c.type, place });

export function derivarEstado(visao: VisaoSala | null): EstadoDoJogo | null {
  const p = visao?.partida;
  if (!visao || !p) return null; // sem sessão, ou partida ainda não começou (lobby)

  const jogadores: JogadorNaMesa[] = p.jogadores.map((j) => ({ ...j, euMesmo: j.id === visao.euId }));
  const buscar = (id: string | null | undefined) => jogadores.find((j) => j.id === id) ?? null;
  const etapa = p.etapa;

  const pergunta: PerguntaType | null = p.pergunta
    ? {
        jogadorOrigem: p.pergunta.jogadorOrigem,
        jogadorAlvo: p.pergunta.jogadorAlvo,
        palpite: p.pergunta.palpite.map((c, i) => ({ type: TIPOS_DO_PALPITE[i], card: paraCard(c, "pergunta") })) as PalpiteType,
      }
    : null;

  const palpite: PalpiteType | null = p.palpite
    ? (p.palpite.map((c, i) => ({ type: TIPOS_DO_PALPITE[i], card: paraCard(c, "palpite") })) as PalpiteType)
    : null;

  return {
    etapa,
    minhaVez: p.minhaVez,
    euEliminado: buscar(visao.euId)?.eliminado ?? false,
    jogadores,
    reveladas: ordernarCartas([...p.minhasCartas, ...p.excedentes].map((c) => paraCard(c, "reveladas"))),
    palpite,
    autorDoPalpite: palpite ? buscar(p.vez) : null,
    palpiteFeito: etapa === "perguntando" || etapa === "respondendo" || etapa === "confirmando",
    // No servidor, "perguntando" só existe depois de uma resposta automática "não tenho".
    respostaDoPalpite: etapa === "confirmando" ? true : etapa === "perguntando" ? false : null,
    podeDecidir: p.podeDecidir,
    alvo: buscar(p.alvo),
    pergunta,
    opcoesResposta: p.pergunta?.opcoes ?? [],
    cartaRecebida: p.cartaRecebida
      ? { de: buscar(p.cartaRecebida.jogadorAlvo), carta: paraCard(p.cartaRecebida.carta, "resposta") }
      : null,
    fim: p.fim
      ? {
          vencedor: buscar(p.fim.vencedor),
          motivo: p.fim.motivo,
          crime: [p.fim.crime.local, p.fim.crime.arma, p.fim.crime.pessoa].map((c) => paraCard(c, "crime")),
        }
      : null,
  };
}
