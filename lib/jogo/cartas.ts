import dados from "../../data/cards.json";
import type { Carta, TipoCarta } from "./tipos";

const TIPOS: readonly string[] = ["local", "arma", "pessoa"];

/** O baralho completo, lido de data/cards.json (a mesma fonte que o front-end usa). */
export const BARALHO: readonly Carta[] = dados.cards.map((c) => {
  if (!TIPOS.includes(c.type)) {
    throw new Error(`Tipo de carta inválido em cards.json: "${c.type}" (${c.name})`);
  }
  return Object.freeze({ name: c.name, type: c.type as TipoCarta });
});

const PORNOME = new Map(BARALHO.map((c) => [c.name, c]));

/** Aceita `unknown` de propósito: o nome vem de JSON enviado pelo cliente. */
export function cartaPorNome(nome: unknown): Carta | undefined {
  return typeof nome === "string" ? PORNOME.get(nome) : undefined;
}

export function cartasDoTipo(tipo: TipoCarta): Carta[] {
  return BARALHO.filter((c) => c.type === tipo);
}
