// Onde o serviço de salas é criado e qual armazenamento ele usa.
//
//  - Com MONGODB_URI definida  → MongoDB (Vercel + Atlas, ou qualquer MongoDB).
//  - Sem MONGODB_URI           → memória (só `npm run dev` e testes). Na Vercel isso é um erro explícito,
//                                porque lá cada requisição pode cair numa instância diferente.
//
// O objeto fica em `globalThis` porque, no modo de desenvolvimento, o Next pode carregar este módulo
// mais de uma vez (cada rota num bundle). Sem isso haveria vários clientes/mapas independentes.

import { MongoClient } from "mongodb";
import { RepositorioMemoria } from "./memoria";
import { RepositorioMongo, type ColecaoMinima } from "./mongo";
import type { RepositorioSalas } from "./repositorio";
import { ServicoSalas } from "./servico";

type Compartilhado = { servico?: ServicoSalas };
const global = globalThis as typeof globalThis & { __detetive?: Compartilhado };

function criarRepositorio(): RepositorioSalas {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    if (process.env.VERCEL) {
      throw new Error(
        "MONGODB_URI não está definida. Conecte o MongoDB Atlas ao projeto (Vercel → Storage / Marketplace) e faça um novo deploy.",
      );
    }
    console.warn("[detetive] MONGODB_URI ausente: as salas ficam em MEMÓRIA (só para desenvolvimento).");
    return new RepositorioMemoria();
  }

  const cliente = new MongoClient(uri, {
    maxPoolSize: 10, // poucas conexões por instância: o plano gratuito do Atlas aceita no máximo 500 no total
    ignoreUndefined: true,
    serverSelectionTimeoutMS: 8000,
  });

  // Na Vercel (Fluid compute) as instâncias são reaproveitadas e suspensas: esta função garante que
  // conexões ociosas sejam fechadas antes da suspensão. Fora da Vercel não é necessária.
  if (process.env.VERCEL) {
    import("@vercel/functions")
      .then((m) => m.attachDatabasePool(cliente))
      .catch((erro) => console.warn("[detetive] attachDatabasePool indisponível:", erro));
  }

  const colecao = cliente.db(process.env.MONGODB_DB ?? "detetive").collection("salas");
  // `Collection<SalaDoc>` tem todos os métodos de ColecaoMinima; o cast só evita brigar com os genéricos do driver.
  return new RepositorioMongo(colecao as unknown as ColecaoMinima);
}

export function obterServico(): ServicoSalas {
  const compartilhado = (global.__detetive ??= {});
  return (compartilhado.servico ??= new ServicoSalas(criarRepositorio()));
}
