// Camada HTTP: converte Request → chamada do serviço → Response.
// As rotas do Next (app/api/salas/**/route.ts) são só uma linha chamando estas funções.
// Mantê-las aqui (e não dentro de route.ts) permite testá-las sem subir o Next.

import { ErroApp, STATUS_HTTP } from "../erros";
import type { PalpiteEntrada } from "../jogo/tipos";
import type { ServicoSalas } from "../salas/servico";
import { fluxoDeEventos, type OpcoesFluxo } from "../salas/sse";
import type { Acao } from "../salas/tipos";

/** As rotas passam uma função (e não o serviço) para que falhas de configuração virem resposta de erro. */
export type ObterServico = () => ServicoSalas;

const CABECALHOS_JSON = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

export function json(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), { status, headers: CABECALHOS_JSON });
}

export function respostaDeErro(erro: unknown): Response {
  if (erro instanceof ErroApp) {
    return json({ erro: { codigo: erro.codigo, mensagem: erro.message } }, STATUS_HTTP[erro.codigo]);
  }
  console.error("[detetive] erro inesperado:", erro); // bug nosso ou banco fora do ar: não vaza detalhes ao cliente
  return json({ erro: { codigo: "erro-interno", mensagem: "Erro inesperado no servidor." } }, 500);
}

async function executar(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (erro) {
    return respostaDeErro(erro);
  }
}

async function lerCorpo(req: Request): Promise<Record<string, unknown>> {
  try {
    const valor: unknown = await req.json();
    if (valor && typeof valor === "object" && !Array.isArray(valor)) return valor as Record<string, unknown>;
  } catch {
    // cai no erro abaixo
  }
  throw new ErroApp("requisicao-invalida", "Envie um corpo JSON válido.");
}

/** POST: o token vem no cabeçalho `Authorization: Bearer <token>` (não aparece em URLs nem em logs de acesso). */
function lerToken(req: Request): string {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!m) throw new ErroApp("nao-autenticado", "Envie o cabeçalho Authorization: Bearer <token>.");
  return m[1];
}

function lerAcao(corpo: Record<string, unknown>): Acao {
  switch (corpo.tipo) {
    case "montar":
      // O conteúdo (nomes e tipos das cartas) é validado pelo motor, em resolverPalpite().
      return { tipo: "montar", palpite: corpo.palpite as PalpiteEntrada };
    case "perguntar":
      if (typeof corpo.alvo !== "string") throw new ErroApp("requisicao-invalida", "Informe o jogador (alvo).");
      return { tipo: "perguntar", alvo: corpo.alvo, palpite: corpo.palpite as PalpiteEntrada | undefined };
    case "responder":
      if (typeof corpo.carta !== "string") throw new ErroApp("requisicao-invalida", "Informe a carta.");
      return { tipo: "responder", carta: corpo.carta };
    case "confirmar":
    case "acusar":
    case "cancelar":
      return { tipo: corpo.tipo };
    default:
      throw new ErroApp("requisicao-invalida", "Ação desconhecida.");
  }
}

// ------------------------------------------------------------------ handlers

export const criarSalaPOST = (req: Request, obter: ObterServico) =>
  executar(async () => {
    const corpo = await lerCorpo(req);
    const credenciais = await obter().criarSala({
      apelido: corpo.apelido,
      capacidade: corpo.capacidade,
      senha: corpo.senha,
    });
    return json(credenciais, 201);
  });

export const listarSalasGET = (obter: ObterServico) =>
  executar(async () => json({ salas: await obter().listarAbertas() }));

export const entrarPOST = (req: Request, codigo: string, obter: ObterServico) =>
  executar(async () => {
    const corpo = await lerCorpo(req);
    return json(await obter().entrar(codigo, { apelido: corpo.apelido, senha: corpo.senha }));
  });

export const sairPOST = (req: Request, codigo: string, obter: ObterServico) =>
  executar(async () => {
    await obter().sair(codigo, lerToken(req));
    return json({ ok: true });
  });

export const iniciarPOST = (req: Request, codigo: string, obter: ObterServico) =>
  executar(async () => json({ visao: await obter().iniciar(codigo, lerToken(req)) }));

export const acaoPOST = (req: Request, codigo: string, obter: ObterServico) =>
  executar(async () => {
    const token = lerToken(req);
    const acao = lerAcao(await lerCorpo(req));
    return json({ visao: await obter().agir(codigo, token, acao) });
  });

/**
 * GET (SSE): o `EventSource` do navegador não consegue enviar cabeçalhos, então aqui o token vai
 * na query string (`?token=`). Trade-off: URLs podem ir parar em logs; por isso o token vale só
 * para esta sala e morre com ela. (Alternativa: fetch() com ReadableStream, que aceita cabeçalhos.)
 */
export function eventosGET(
  req: Request,
  codigo: string,
  obter: ObterServico,
  opcoes: Partial<OpcoesFluxo> = {},
): Promise<Response> {
  return executar(async () => {
    const servico = obter();
    const token = new URL(req.url).searchParams.get("token") ?? "";
    const cabecalhoId = req.headers.get("last-event-id");
    const ultimoId = cabecalhoId !== null && /^\d+$/.test(cabecalhoId) ? Number(cabecalhoId) : undefined;

    // Quando o navegador fecha a conexão, o `signal` da requisição dispara e o gerador para.
    const parar = new AbortController();
    req.signal.addEventListener("abort", () => parar.abort(), { once: true });

    const fluxo = fluxoDeEventos(servico, codigo, token, { ultimoId, signal: parar.signal, ...opcoes });

    // Lemos a primeira mensagem ANTES de montar a resposta: assim token inválido → 401, sala inexistente → 404.
    const primeira = await fluxo.next();

    const codificador = new TextEncoder();
    let encerrado = false; // vira true quando o stream acaba ou o navegador fecha a conexão
    const corpo = new ReadableStream<Uint8Array>({
      start(controle) {
        if (primeira.done) {
          encerrado = true;
          controle.close();
        } else {
          controle.enqueue(codificador.encode(primeira.value));
        }
      },
      async pull(controle) {
        try {
          const proxima = await fluxo.next();
          if (encerrado) return; // o navegador fechou enquanto esperávamos a próxima mensagem
          if (proxima.done) {
            encerrado = true;
            controle.close();
          } else {
            controle.enqueue(codificador.encode(proxima.value));
          }
        } catch (erro) {
          if (encerrado) return;
          encerrado = true;
          console.error("[detetive] falha no stream de eventos:", erro);
          controle.close(); // o navegador reconecta sozinho
        }
      },
      async cancel() {
        encerrado = true;
        parar.abort();
        await fluxo.return(undefined);
      },
    });

    return new Response(corpo, {
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        "x-accel-buffering": "no", // pede a proxies (ex.: nginx) que não segurem os dados em buffer
      },
    });
  });
}
