// A "visão" é o que UM jogador pode saber sobre a partida.
// Regra de ouro: o servidor nunca manda a mão dos outros nem o crime (até o fim).
// O palpite, ao contrário, é PÚBLICO: quem o monta o anuncia a todos.
// Toda informação sigilosa passa por aqui, então é aqui que os testes de sigilo olham.

import { palpiteAnunciado, todosConsultados } from "./motor";
import type { Carta, Crime, Partida, Turno } from "./tipos";

export type VisaoPartida = {
  etapa: Turno["etapa"];
  vez: string;
  minhaVez: boolean;
  jogadores: {
    id: string;
    apelido: string;
    eliminado: boolean;
    saiu: boolean;
    naVez: boolean;
    consultado: boolean; // só é true para quem está perguntando
  }[];
  minhasCartas: Carta[];
  excedentes: Carta[];
  /** [local, arma, pessoa]. PÚBLICO: todos veem o palpite assim que ele é montado, até o fim do turno. */
  palpite: Carta[] | null;
  /** Quem está sendo perguntado agora (informação pública: o status da sala já diz isso). */
  alvo: string | null;
  /** Quem perguntou: já perguntou a todos e ninguém tem → pode acusar ou cancelar. */
  podeDecidir: boolean;
  /** Só para o jogador perguntado, quando ele precisa escolher uma carta. */
  pergunta: { jogadorOrigem: string; jogadorAlvo: string; palpite: Carta[]; opcoes: string[] } | null;
  /** Só para quem perguntou, quando um jogador mostrou uma carta e falta o "Ok". */
  cartaRecebida: { jogadorAlvo: string; carta: Carta } | null;
  /** Só existe depois do fim; aí o crime é revelado a todos. */
  fim: { vencedor: string | null; motivo: string; crime: Crime } | null;
};

export function visaoDaPartida(p: Partida, euId: string): VisaoPartida {
  const t = p.turno;
  const souQuemPergunta = p.vez === euId && t.etapa !== "fim";
  const consultados = t.etapa === "perguntando" || t.etapa === "respondendo" || t.etapa === "confirmando"
    ? t.consultados
    : [];

  const anunciado = palpiteAnunciado(t);
  const palpiteDoTurno = anunciado ? [anunciado.local, anunciado.arma, anunciado.pessoa] : null;

  const souAlvoAgora = t.etapa === "respondendo" && t.alvo === euId;

  return {
    etapa: t.etapa,
    vez: p.vez,
    minhaVez: souQuemPergunta,
    jogadores: p.jogadores.map((j) => ({
      id: j.id,
      apelido: j.apelido,
      eliminado: j.eliminado,
      saiu: j.saiu,
      naVez: j.id === p.vez && t.etapa !== "fim",
      consultado: souQuemPergunta && consultados.includes(j.id),
    })),
    minhasCartas: p.maos[euId] ?? [],
    excedentes: p.excedentes,
    palpite: palpiteDoTurno, // público: igual para todos os jogadores
    alvo: t.etapa === "respondendo" || t.etapa === "confirmando" ? t.alvo : null,
    podeDecidir: souQuemPergunta && t.etapa === "perguntando" && todosConsultados(p, t.consultados),
    pergunta:
      t.etapa === "respondendo" && souAlvoAgora
        ? {
            jogadorOrigem: p.vez,
            jogadorAlvo: t.alvo,
            palpite: [t.palpite.local, t.palpite.arma, t.palpite.pessoa],
            opcoes: t.opcoes,
          }
        : null,
    cartaRecebida:
      t.etapa === "confirmando" && souQuemPergunta ? { jogadorAlvo: t.alvo, carta: t.carta } : null,
    fim: p.fim ? { ...p.fim, crime: p.crime } : null,
  };
}
