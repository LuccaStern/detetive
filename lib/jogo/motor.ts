// Motor do jogo: FUNÇÕES PURAS que aplicam as regras do fluxograma.
// Entram uma partida e uma jogada; saem a NOVA partida e os eventos a publicar.
// Não há banco, HTTP nem relógio aqui, por isso é a parte mais fácil de testar.

import { ErroApp } from "../erros";
import { BARALHO, cartaPorNome, cartasDoTipo } from "./cartas";
import { embaralhar, rngSeguro, sortear, type Rng } from "./rng";
import type {
  Carta,
  Crime,
  EventoNovo,
  MotivoFim,
  Palpite,
  PalpiteEntrada,
  Partida,
} from "./tipos";

export type Resultado = { partida: Partida; eventos: EventoNovo[] };

// ---------------------------------------------------------------- utilitários

const status = (texto: string): EventoNovo => ({ tipo: "status", dados: { texto } });
const cartasDoPalpite = (p: Palpite): Carta[] => [p.local, p.arma, p.pessoa];
const nome = (p: Partida, id: string) => p.jogadores.find((j) => j.id === id)?.apelido ?? "?";

/** Já perguntei a todos os outros jogadores? (então só resta acusar ou cancelar) */
export function todosConsultados(p: Partida, consultados: string[]): boolean {
  return consultados.length >= p.jogadores.length - 1;
}

function exigirVez(p: Partida, quem: string) {
  if (p.turno.etapa === "fim") {
    throw new ErroApp("etapa-invalida", "A partida já terminou.");
  }
  if (p.vez !== quem) {
    throw new ErroApp("nao-e-sua-vez", "Não é a sua vez.");
  }
}

// ------------------------------------------------------------- início da partida

/**
 * Sorteia o crime (1 local + 1 arma + 1 pessoa), embaralha o resto e distribui igualmente.
 * O que sobra da divisão (excedentes) é público e de todos: qualquer jogador pode mostrá-las ao responder.
 * Também sorteia quem começa.
 */
export function criarPartida(
  jogadores: { id: string; apelido: string }[],
  rng: Rng = rngSeguro,
): Resultado {
  if (jogadores.length < 3 || jogadores.length > 4) {
    throw new ErroApp("requisicao-invalida", "A partida precisa de 3 ou 4 jogadores.");
  }
  if (new Set(jogadores.map((j) => j.id)).size !== jogadores.length) {
    throw new ErroApp("requisicao-invalida", "Jogadores repetidos.");
  }

  const crime: Crime = {
    local: sortear(cartasDoTipo("local"), rng),
    arma: sortear(cartasDoTipo("arma"), rng),
    pessoa: sortear(cartasDoTipo("pessoa"), rng),
  };
  const nomesDoCrime = new Set([crime.local.name, crime.arma.name, crime.pessoa.name]);

  // O crime sai do baralho; o resto (as cartas "inocentes") é embaralhado.
  const inocentes = embaralhar(
    BARALHO.filter((c) => !nomesDoCrime.has(c.name)),
    rng,
  );
  const porJogador = Math.floor(inocentes.length / jogadores.length);

  const maos: Record<string, Carta[]> = {};
  jogadores.forEach((j, i) => {
    maos[j.id] = inocentes.slice(i * porJogador, (i + 1) * porJogador);
  });
  const excedentes = inocentes.slice(porJogador * jogadores.length);

  // Quem começa é sorteado; depois a ordem segue a de entrada na sala.
  const inicio = rng(jogadores.length);
  const ordem = [...jogadores.slice(inicio), ...jogadores.slice(0, inicio)].map((j) => ({
    id: j.id,
    apelido: j.apelido,
    eliminado: false,
    saiu: false,
  }));

  const partida: Partida = {
    crime,
    maos,
    excedentes,
    jogadores: ordem,
    vez: ordem[0].id,
    turno: { etapa: "palpite" },
  };
  return {
    partida,
    eventos: [status("A partida começou!"), ...eventosDeInicioDeVez(partida)],
  };
}

function eventosDeInicioDeVez(p: Partida): EventoNovo[] {
  return [
    { tipo: "sua-vez", para: p.vez, dados: {} },
    status(`${nome(p, p.vez)} está montando um palpite.`),
  ];
}

// ---------------------------------------------------------------- jogadas

/** Valida um palpite vindo do cliente: três nomes, cada um do tipo certo. */
function resolverPalpite(e: PalpiteEntrada | undefined): Palpite {
  const local = cartaPorNome(e?.local);
  const arma = cartaPorNome(e?.arma);
  const pessoa = cartaPorNome(e?.pessoa);
  if (local?.type !== "local" || arma?.type !== "arma" || pessoa?.type !== "pessoa") {
    throw new ErroApp("palpite-invalido", "Monte um palpite com um local, uma arma e uma pessoa.");
  }
  return { local, arma, pessoa };
}

/**
 * As cartas que `jogador` pode mostrar a este palpite: as da própria mão E as excedentes do palpite.
 * As excedentes são de todos (o servidor as envia a todos os jogadores), então qualquer um pode mostrá-las.
 * Primeiro vêm as da mão, depois as excedentes.
 */
function cartasQueOJogadorPodeMostrar(p: Partida, jogador: string, palpite: Palpite): Carta[] {
  const nomesDoPalpite = new Set(cartasDoPalpite(palpite).map((c) => c.name));
  return [...p.maos[jogador], ...p.excedentes].filter((c) => nomesDoPalpite.has(c.name));
}

/**
 * O jogador da vez pergunta a UM outro jogador (passos "monta palpite → escolhe alguém" do fluxograma).
 * `entrada` só é usada na primeira pergunta do turno; nas seguintes o palpite já está fixado.
 */
export function perguntar(
  partida: Partida,
  quem: string,
  entrada: PalpiteEntrada | undefined,
  alvo: string,
): Resultado {
  const p = structuredClone(partida);
  exigirVez(p, quem);

  let palpite: Palpite;
  let consultados: string[];
  if (p.turno.etapa === "palpite") {
    palpite = resolverPalpite(entrada);
    consultados = [];
  } else if (p.turno.etapa === "perguntando") {
    palpite = p.turno.palpite;
    consultados = [...p.turno.consultados];
  } else {
    throw new ErroApp("etapa-invalida", "Termine a pergunta atual antes de fazer outra.");
  }

  const jogadorAlvo = p.jogadores.find((j) => j.id === alvo);
  if (!jogadorAlvo || alvo === quem) {
    throw new ErroApp("alvo-invalido", "Escolha outro jogador da partida.");
  }
  if (consultados.includes(alvo)) {
    throw new ErroApp("alvo-invalido", "Você já perguntou a este jogador neste turno.");
  }

  const eu = nome(p, quem);
  const ele = nome(p, alvo);
  const opcoes = cartasQueOJogadorPodeMostrar(p, alvo, palpite).map((c) => c.name);

  // "O jogador escolhido tem alguma das três cartas? (verificação automática)" → NÃO
  // (nem na mão, nem entre as excedentes, que são de todos)
  if (opcoes.length === 0) {
    consultados.push(alvo);
    p.turno = { etapa: "perguntando", palpite, consultados };
    const texto = todosConsultados(p, consultados)
      ? `Ninguém tem as cartas de ${eu}. ${eu} decide entre acusar e cancelar.`
      : `${ele} não tem nenhuma das cartas perguntadas. ${eu} escolhe a quem perguntar em seguida.`;
    return {
      partida: p,
      eventos: [
        { tipo: "resposta", para: quem, dados: { jogadorAlvo: alvo, carta: null } },
        status(texto),
      ],
    };
  }

  // Quem saiu da partida não pode escolher: o servidor mostra a primeira carta por ele.
  if (jogadorAlvo.saiu) {
    return mostrarCarta(p, alvo, palpite, consultados, opcoes[0]);
  }

  // → SIM: a pergunta vai SÓ para o jogador perguntado, que precisa escolher uma carta.
  p.turno = { etapa: "respondendo", palpite, consultados, alvo, opcoes };
  return {
    partida: p,
    eventos: [
      status(`${eu} perguntou a ${ele}. ${ele} está escolhendo uma carta para mostrar.`),
      {
        tipo: "pergunta",
        para: alvo,
        dados: {
          jogadorOrigem: quem,
          jogadorAlvo: alvo,
          palpite: cartasDoPalpite(palpite),
          opcoes,
        },
      },
    ],
  };
}

/** O jogador perguntado escolhe a carta (mesmo que tenha só uma) e ela vai para quem perguntou. */
export function responder(partida: Partida, quem: string, nomeDaCarta: string): Resultado {
  const p = structuredClone(partida);
  const t = p.turno;
  if (t.etapa !== "respondendo") {
    throw new ErroApp("etapa-invalida", "Não há pergunta para você responder agora.");
  }
  if (t.alvo !== quem) {
    throw new ErroApp("nao-e-sua-vez", "Esta pergunta é para outro jogador.");
  }
  if (!t.opcoes.includes(nomeDaCarta)) {
    throw new ErroApp("carta-invalida", "Escolha uma das cartas que você tem e que foram perguntadas.");
  }
  return mostrarCarta(p, quem, t.palpite, t.consultados, nomeDaCarta);
}

/** Passa a carta escolhida para quem perguntou e espera o "OK" dele. (Altera `p` — já é uma cópia.) */
function mostrarCarta(
  p: Partida,
  alvo: string,
  palpite: Palpite,
  consultados: string[],
  nomeDaCarta: string,
): Resultado {
  const carta = [...p.maos[alvo], ...p.excedentes].find((c) => c.name === nomeDaCarta);
  if (!carta) throw new ErroApp("carta-invalida", "Essa carta não está na mão do jogador nem entre as excedentes.");
  p.turno = { etapa: "confirmando", palpite, consultados: [...consultados, alvo], alvo, carta };
  return {
    partida: p,
    eventos: [
      { tipo: "resposta", para: p.vez, dados: { jogadorAlvo: alvo, carta } },
      status(`${nome(p, alvo)} mostrou uma carta a ${nome(p, p.vez)}.`),
    ],
  };
}

/** Quem perguntou viu a carta e clica em "Ok": passa a vez. */
export function confirmar(partida: Partida, quem: string): Resultado {
  const p = structuredClone(partida);
  exigirVez(p, quem);
  if (p.turno.etapa !== "confirmando") {
    throw new ErroApp("etapa-invalida", "Não há carta para confirmar.");
  }
  return passarVez(p, `${nome(p, quem)} terminou a jogada.`);
}

/** "Cancelar": só aparece depois de perguntar a todos sem encontrar ninguém com as cartas. */
export function cancelar(partida: Partida, quem: string): Resultado {
  const p = structuredClone(partida);
  exigirVez(p, quem);
  exigirDecisao(p);
  return passarVez(p, `${nome(p, quem)} cancelou o palpite.`);
}

/** "Acusar": o palpite é comparado com o crime. Acertou = fim; errou = eliminado. */
export function acusar(partida: Partida, quem: string): Resultado {
  const p = structuredClone(partida);
  exigirVez(p, quem);
  const palpite = exigirDecisao(p);

  const acertou =
    palpite.local.name === p.crime.local.name &&
    palpite.arma.name === p.crime.arma.name &&
    palpite.pessoa.name === p.crime.pessoa.name;

  if (acertou) {
    return encerrar(p, quem, "acusacao-correta", [status(`${nome(p, quem)} acusou e acertou!`)]);
  }
  const jogador = p.jogadores.find((j) => j.id === quem)!;
  jogador.eliminado = true;
  return passarVez(
    p,
    `${jogador.apelido} acusou e errou: está eliminado, mas continua respondendo às perguntas.`,
  );
}

/** Garante que estamos na decisão final (perguntou a todos, ninguém tem) e devolve o palpite. */
function exigirDecisao(p: Partida): Palpite {
  const t = p.turno;
  if (t.etapa !== "perguntando" || !todosConsultados(p, t.consultados)) {
    throw new ErroApp("etapa-invalida", "Só é possível acusar ou cancelar depois de perguntar a todos.");
  }
  return t.palpite;
}

// ------------------------------------------------- troca de vez e fim de jogo

function passarVez(p: Partida, textoAntes: string): Resultado {
  const eventos: EventoNovo[] = [status(textoAntes)];
  const i = p.jogadores.findIndex((j) => j.id === p.vez);
  for (let k = 1; k <= p.jogadores.length; k++) {
    // k = length volta para o próprio jogador: é o caso de um único jogador ainda ativo.
    const candidato = p.jogadores[(i + k) % p.jogadores.length];
    if (!candidato.eliminado && !candidato.saiu) {
      p.vez = candidato.id;
      p.turno = { etapa: "palpite" };
      return { partida: p, eventos: [...eventos, ...eventosDeInicioDeVez(p)] };
    }
  }
  return encerrar(p, null, "todos-eliminados", eventos);
}

function encerrar(
  p: Partida,
  vencedor: string | null,
  motivo: MotivoFim,
  eventos: EventoNovo[],
): Resultado {
  p.turno = { etapa: "fim" };
  p.fim = { vencedor, motivo };
  const resumo =
    vencedor === null
      ? "Fim de jogo: ninguém desvendou o crime."
      : `Fim de jogo: ${nome(p, vencedor)} venceu!`;
  return {
    partida: p,
    eventos: [
      ...eventos,
      status(resumo),
      { tipo: "fim", dados: { vencedor, motivo, crime: p.crime } },
    ],
  };
}

/**
 * Alguém abandonou a partida. Para o jogo nunca travar esperando essa pessoa:
 *  - se era a vez dela, a vez passa;
 *  - se ela devia escolher uma carta, o servidor escolhe;
 *  - se sobrou só uma pessoa, a partida acaba.
 */
export function sairDaPartida(partida: Partida, quem: string): Resultado {
  const p = structuredClone(partida);
  const jogador = p.jogadores.find((j) => j.id === quem);
  if (!jogador || jogador.saiu || p.turno.etapa === "fim") return { partida: p, eventos: [] };

  jogador.saiu = true;
  const eventos: EventoNovo[] = [status(`${jogador.apelido} saiu da partida.`)];

  const restantes = p.jogadores.filter((j) => !j.saiu);
  if (restantes.length <= 1) {
    const unico = restantes[0] && !restantes[0].eliminado ? restantes[0].id : null;
    return encerrar(p, unico, "demais-sairam", eventos);
  }

  let resultado: Resultado = { partida: p, eventos: [] };
  const t = p.turno;
  if (p.vez === quem) {
    resultado = passarVez(p, `${jogador.apelido} não joga mais; a vez passa.`);
  } else if (t.etapa === "respondendo" && t.alvo === quem) {
    resultado = mostrarCarta(p, quem, t.palpite, t.consultados, t.opcoes[0]);
  }
  return { partida: resultado.partida, eventos: [...eventos, ...resultado.eventos] };
}
