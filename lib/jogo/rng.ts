import { randomInt } from "node:crypto";

/**
 * Gerador de números aleatórios: recebe um limite (exclusivo) e devolve um inteiro em [0, limite).
 * É um PARÂMETRO das funções do motor para que os testes possam usar sorteios previsíveis.
 */
export type Rng = (limiteExclusivo: number) => number;

/** Em produção usamos o gerador criptográfico do Node (o sorteio do crime não pode ser previsível). */
export const rngSeguro: Rng = (limite) => randomInt(limite);

export function sortear<T>(itens: readonly T[], rng: Rng = rngSeguro): T {
  return itens[rng(itens.length)];
}

/** Fisher–Yates: embaralha uma CÓPIA, sem alterar a lista original. */
export function embaralhar<T>(itens: readonly T[], rng: Rng = rngSeguro): T[] {
  const copia = [...itens];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}
