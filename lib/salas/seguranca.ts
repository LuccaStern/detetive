// Credenciais e segredos. Tudo usa node:crypto (nada de Math.random para segurança).

import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt) as unknown as (
  senha: string,
  sal: Buffer,
  tamanho: number,
) => Promise<Buffer>;

// Sem 0/O, 1/I/L: o código da sala é digitado por gente.
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function gerarCodigo(tamanho = 5): string {
  return Array.from({ length: tamanho }, () => ALFABETO[randomInt(ALFABETO.length)]).join("");
}

/** Id público do jogador (aparece para todos na sala). */
export const gerarId = () => randomBytes(6).toString("base64url");

/** Token secreto do jogador (só ele conhece): 24 bytes aleatórios = 192 bits. */
export const gerarToken = () => randomBytes(24).toString("base64url");

/** Guardamos só o hash do token: quem ler o banco não consegue se passar por um jogador. */
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Comparação em tempo constante (evita descobrir o hash byte a byte medindo o tempo de resposta). */
export function iguais(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export type SenhaGuardada = { sal: string; hash: string };

export async function criarSenha(senha: string): Promise<SenhaGuardada> {
  const sal = randomBytes(16);
  const hash = await scryptAsync(senha, sal, 32);
  return { sal: sal.toString("hex"), hash: hash.toString("hex") };
}

export async function conferirSenha(senha: unknown, guardada: SenhaGuardada): Promise<boolean> {
  if (typeof senha !== "string") return false;
  const hash = await scryptAsync(senha, Buffer.from(guardada.sal, "hex"), 32);
  return iguais(hash.toString("hex"), guardada.hash);
}
