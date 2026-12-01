import { connection } from "next/server";
import { eventosGET } from "@/lib/http/handlers";
import { obterServico } from "@/lib/salas/conexao";

// Tempo máximo (s) da função na Vercel. O stream se encerra sozinho aos ~270 s e o navegador reconecta.
export const maxDuration = 300;

// Stream de eventos (SSE). `connection()` garante que isto nunca é pré-renderizado no build.
export async function GET(request: Request, ctx: { params: Promise<{ codigo: string }> }) {
  await connection();
  const { codigo } = await ctx.params;
  return eventosGET(request, codigo, obterServico);
}
