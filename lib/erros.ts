// Erros "esperados" da aplicação (regra do jogo violada, senha errada, sala cheia...).
// Eles viram respostas HTTP 4xx. Qualquer outro erro é bug nosso e vira 500.

export type CodigoErro =
  | "requisicao-invalida"
  | "nao-autenticado"
  | "senha-incorreta"
  | "sala-nao-encontrada"
  | "sala-cheia"
  | "apelido-em-uso"
  | "partida-em-andamento"
  | "partida-nao-iniciada"
  | "poucos-jogadores"
  | "conflito"
  | "nao-e-sua-vez"
  | "etapa-invalida"
  | "palpite-invalido"
  | "alvo-invalido"
  | "carta-invalida";

export const STATUS_HTTP: Record<CodigoErro, number> = {
  "requisicao-invalida": 400,
  "nao-autenticado": 401,
  "senha-incorreta": 403,
  "sala-nao-encontrada": 404,
  "sala-cheia": 409,
  "apelido-em-uso": 409,
  "partida-em-andamento": 409,
  "partida-nao-iniciada": 409,
  "poucos-jogadores": 409,
  conflito: 409,
  "nao-e-sua-vez": 409,
  "etapa-invalida": 409,
  "palpite-invalido": 422,
  "alvo-invalido": 422,
  "carta-invalida": 422,
};

export class ErroApp extends Error {
  readonly codigo: CodigoErro;

  constructor(codigo: CodigoErro, mensagem: string) {
    super(mensagem);
    this.name = "ErroApp";
    this.codigo = codigo;
  }
}
