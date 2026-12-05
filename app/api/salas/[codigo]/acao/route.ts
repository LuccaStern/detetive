import { acaoPOST } from "@/lib/http/handlers";
import { obterServico } from "@/lib/salas/conexao";

// Jogadas: { tipo: "montar" | "perguntar" | "responder" | "confirmar" | "acusar" | "cancelar", ... }
export async function POST(request: Request, ctx: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await ctx.params;
  return acaoPOST(request, codigo, obterServico);
}
