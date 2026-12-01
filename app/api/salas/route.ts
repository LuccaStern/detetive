import { connection } from "next/server";
import { criarSalaPOST, listarSalasGET } from "@/lib/http/handlers";
import { obterServico } from "@/lib/salas/conexao";

// Lista as salas abertas. `connection()` avisa o Next (cacheComponents) que isto roda a cada requisição.
export async function GET() {
  await connection();
  return listarSalasGET(obterServico);
}

// Cria uma sala: { apelido, capacidade: 3 | 4, senha? } → { codigo, jogadorId, token }
export async function POST(request: Request) {
  return criarSalaPOST(request, obterServico);
}
