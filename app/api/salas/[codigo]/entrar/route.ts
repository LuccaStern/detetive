import { entrarPOST } from "@/lib/http/handlers";
import { obterServico } from "@/lib/salas/conexao";

// Entra numa sala: { apelido, senha? } → { codigo, jogadorId, token }
export async function POST(request: Request, ctx: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await ctx.params;
  return entrarPOST(request, codigo, obterServico);
}
