import { sairPOST } from "@/lib/http/handlers";
import { obterServico } from "@/lib/salas/conexao";

// Sai da sala (no lobby) ou abandona a partida em andamento.
export async function POST(request: Request, ctx: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await ctx.params;
  return sairPOST(request, codigo, obterServico);
}
