import { iniciarPOST } from "@/lib/http/handlers";
import { obterServico } from "@/lib/salas/conexao";

// Qualquer jogador da sala inicia a partida (mínimo de 3 jogadores).
export async function POST(request: Request, ctx: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await ctx.params;
  return iniciarPOST(request, codigo, obterServico);
}
