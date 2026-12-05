// Server-Sent Events: o servidor mantém uma resposta HTTP aberta e vai escrevendo "mensagens" nela.
// Formato de cada mensagem (texto puro, terminada por linha em branco):
//   id: 12                ← opcional; o navegador devolve o último em `Last-Event-ID` ao reconectar
//   event: status         ← nome do evento (o cliente escuta com addEventListener("status", ...))
//   data: {"texto":"..."} ← conteúdo (uma linha de JSON)

import { ErroApp } from "../erros";
import type { ServicoSalas } from "./servico";

export function formatarEvento(nome: string, dados: unknown, id?: number): string {
  return `${id === undefined ? "" : `id: ${id}\n`}event: ${nome}\ndata: ${JSON.stringify(dados)}\n\n`;
}

export type OpcoesFluxo = {
  /** Último `id` que o cliente já recebeu (cabeçalho Last-Event-ID). */
  ultimoId?: number;
  /** De quanto em quanto tempo conferimos se a sala mudou. */
  intervaloMs: number;
  /** Se nada for enviado por este tempo, mandamos um comentário só para manter a conexão viva. */
  heartbeatMs: number;
  /** A conexão se encerra sozinha antes do limite da plataforma; o navegador reconecta. */
  duracaoMaxMs: number;
  signal?: AbortSignal;
  agora: () => number;
  dormir: (ms: number, signal?: AbortSignal) => Promise<void>;
};

const PADRAO: OpcoesFluxo = {
  intervaloMs: 1000,
  heartbeatMs: 15_000,
  duracaoMaxMs: 270_000, // a função da Vercel tem maxDuration = 300 s
  agora: Date.now,
  dormir: (ms, signal) =>
    new Promise<void>((resolve) => {
      const t = setTimeout(resolve, ms);
      signal?.addEventListener(
        "abort",
        () => {
          clearTimeout(t);
          resolve();
        },
        { once: true },
      );
    }),
};

/**
 * Gera, em texto SSE, tudo o que um jogador deve receber:
 *  1. na conexão: `retry:` + os eventos que ele perdeu + o `estado` completo;
 *  2. depois, a cada mudança da sala: eventos novos (status, sua-vez, palpite, pergunta, resposta, fim) + `estado`.
 * Erros antes da primeira mensagem (token inválido, sala inexistente) são LANÇADOS, para a rota
 * poder responder 401/404 de verdade; depois disso viram um evento `erro` e o fluxo termina.
 */
export async function* fluxoDeEventos(
  servico: ServicoSalas,
  codigo: string,
  token: string,
  opcoes: Partial<OpcoesFluxo> = {},
): AsyncGenerator<string> {
  const o = { ...PADRAO, ...opcoes };
  const inicio = o.agora();
  let cursor = o.ultimoId;
  let versaoVista: number | null = null;
  let ultimaSaida = inicio;

  while (!o.signal?.aborted) {
    const versao: number | null = versaoVista === null ? null : await servico.versaoAtual(codigo);

    if (versaoVista !== null && versao === null) {
      yield formatarEvento("sala-encerrada", {});
      return;
    }

    if (versao === null || versao !== versaoVista) {
      let foto: Awaited<ReturnType<ServicoSalas["instantaneo"]>>;
      try {
        foto = await servico.instantaneo(codigo, token, cursor);
      } catch (erro) {
        if (versaoVista === null) throw erro; // primeira leitura: a rota responde com o status HTTP certo
        if (erro instanceof ErroApp) {
          yield formatarEvento("erro", { codigo: erro.codigo, mensagem: erro.message });
          return;
        }
        throw erro;
      }
      let saida = versaoVista === null ? "retry: 2000\n\n" : "";
      for (const e of foto.eventos) saida += formatarEvento(e.tipo, e.dados, e.seq);
      saida += formatarEvento("estado", foto.visao);
      versaoVista = foto.versao;
      cursor = foto.seqMaximo;
      ultimaSaida = o.agora();
      yield saida;
    } else if (o.agora() - ultimaSaida >= o.heartbeatMs) {
      ultimaSaida = o.agora();
      yield ": ping\n\n";
    }

    if (o.agora() - inicio >= o.duracaoMaxMs) return;
    await o.dormir(o.intervaloMs, o.signal);
  }
}
