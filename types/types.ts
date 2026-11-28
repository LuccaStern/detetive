export type CardType = {
    name: string;
    type: string;
    place: string;
}

export type CrimeType = {
    local: CardType;
    arma: CardType;
    pessoa: CardType;
}

export type PalpiteType = {type: string, card: CardType | undefined }[]
// index 1 é sempre local
// index 2 é sempre arma
// index 3 é sempre pessoa

export type PerguntaType = {
    jogadorOrigem: string,
    jogadorAlvo: string,
    palpite: PalpiteType
}