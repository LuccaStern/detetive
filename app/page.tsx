
'use client'

import PopUpMao from '@/components/PopUpMao'
import Card from '@/components/Card'
import Hand from '@/components/Hand'
import Lobby from '@/components/Lobby'
import { useSala } from '@/hooks/useSala'
import { CardType, PalpiteType } from '@/types/types'
import CardsJSON from '@/data/cards.json'
import React from 'react'

// Os três espaços do palpite, sempre nesta ordem: local, arma, pessoa (a mesma ordem do servidor).
const palpiteVazio = (): PalpiteType => [
    {type: "Local", card: undefined as CardType | undefined},
    {type: "Arma", card: undefined as CardType | undefined},
    {type: "Pessoa", card: undefined as CardType | undefined}
]

export default function Home() {

    // Tudo o que vem do servidor (sala, vez, cartas, pergunta...) está neste hook.
    const sala = useSala()
    const jogo = sala.jogo // null enquanto não há partida em andamento

    const [baralhoPessoal, setBaralhoPessoal] = React.useState<CardType[]>(CardsJSON.cards)

    const [montes, setMontes] = React.useState([{name: "Mão", colapsed: false}] as {name: string, colapsed: boolean}[])
    const [montePrincipal, setMontePrincipal] = React.useState('Mão')

    const [tags, setTags] = React.useState([] as string[])

    // O palpite é montado na tela (arrastando cartas). Assim que as três cartas estão nos espaços, ele é
    // enviado ao servidor (sala.montarPalpite), que o mostra a TODOS os jogadores antes de perguntar a alguém.
    const [palpite, setPalpite] = React.useState<PalpiteType>(palpiteVazio)

    const [popUpMao, setPopUpMao] = React.useState({show: false, add: true, monteAtual: ''} as {show: boolean, add: boolean | null, monteAtual: string})

    // Nova vez (ou novo turno do mesmo jogador): começa com o palpite em branco.
    const vezAtual = sala.visao?.partida?.vez
    const etapa = jogo?.etapa
    React.useEffect(() => {
        if (etapa === 'palpite') setPalpite(palpiteVazio())
    }, [vezAtual, etapa])

    // Quais cartas reveladas (mão + excedentes) o servidor aceita como resposta: ficam destacadas em amarelo.
    const opcoesResposta = React.useMemo(
        () => jogo ? jogo.reveladas.flatMap((r, index) => jogo.opcoesResposta.includes(r.name) ? [index] : []) : [],
        [jogo]
    )

    function receberCartaPalpite(
        e: React.DragEvent<HTMLDivElement>,
        index: number
    ) {
        e.preventDefault()

        let nomeCarta: string | null = null

        // Tenta recuperar os dados em JSON
        const json = e.dataTransfer.getData("application/json")

        if (json) {
            try {
                const data = JSON.parse(json)

                if (data.type !== "card") return

                nomeCarta = data.name
            } catch {
                return
            }
        } else {
            // Compatibilidade com a implementação anterior
            nomeCarta = e.dataTransfer.getData("text/plain")
        }

        if (!nomeCarta) return

        // Procura a carta no baralho pessoal
        const carta = baralhoPessoal.find(
            c => c.name === nomeCarta
        )

        if (!carta) return

        // Verifica o tipo permitido
        const tiposPermitidos: Record<string, string> = {
            Local: "local",
            Arma: "arma",
            Pessoa: "pessoa"
        }

        const tipoEsperado = tiposPermitidos[palpite[index].type]

        if (carta.type !== tipoEsperado) return

        // Adiciona uma cópia ao palpite
        const novoPalpite = palpite.map((item, i) =>
            i === index
                ? { ...item, card: { ...carta } }
                : item
        )
        setPalpite(novoPalpite)

        // Palpite completo: o servidor o anuncia a todos os jogadores. Se o envio falhar, o erro aparece
        // na tela e basta soltar uma carta de novo para tentar outra vez.
        const [local, arma, pessoa] = novoPalpite
        if (local.card && arma.card && pessoa.card) {
            sala.montarPalpite({ local: local.card.name, arma: arma.card.name, pessoa: pessoa.card.name })
        }
    }

    // Pergunta ao jogador escolhido. O palpite já foi anunciado (montarPalpite): o servidor o conhece
    // e usa o que guardou, então aqui só vai o alvo.
    function perguntarPara(idDoJogador: string) {
        sala.perguntar(idDoJogador)
    }

    if (!sala.pronto) return null

    // Sem partida em andamento: tela de salas (criar, entrar, esperar os jogadores e iniciar).
    if (!jogo) return <Lobby sala={sala} setBaralhoPessoal={setBaralhoPessoal} />

    const outrosJogadores = jogo.jogadores.filter(j => !j.euMesmo)
    // O palpite está pronto quando o servidor o anunciou (jogo.palpite): aí todos o veem e eu escolho a quem
    // perguntar. Como vem do servidor, não depende do que está na tela (que se perde se a página recarregar).
    const palpitePronto = jogo.palpite !== null

    return (
        <div className="flex flex-col w-screen h-screen">

            { popUpMao.show &&
                <PopUpMao montes={montes} setMontes={setMontes}
                    baralhoPessoal={baralhoPessoal} setBaralhoPessoal={setBaralhoPessoal}
                    add={popUpMao.add} monteAtual={popUpMao.monteAtual} setPopUpMao={setPopUpMao}
                    montePrincipal={montePrincipal} setMontePrincipal={setMontePrincipal}
                    tags={tags} setTags={setTags} />
            }

            {/* TABLE */}
            <div className="flex flex-col items-center justify-start w-full h-full"
                style={{filter: popUpMao.show ? 'blur(5px)' : 'none'}} >

                <div className='flex flex-row w-full justify-between items-start h-36'>
                    {/* <img src="/logo.png" className='max-w-92 w-0 md:w-full min-w-0' alt="Logo do Detetive" /> */}
                    <div className='flex flex-col w-full justify-start items-end'>
                        <div className='flex flex-row items-start justify-between w-full'>
                            <div className='flex flex-row justify-evenly w-full md:max-w-fit p-2 gap-2 bg-[#005500] rounded-br-2xl'>
                                {/* O palpite é público: assim que é montado, todos os jogadores veem as três cartas */}
                                { jogo.palpite ? (
                                    <>
                                    { jogo.palpite.map(({type, card}, index) => (
                                        <Card key={index} draggable={false} carta={card}/>
                                    ))}
                                    </>
                                ) : (
                                    <>
                                    { ["Palpite", "Da", "Vez"].map((phText, index) => (
                                        <Card key={index} draggable={false} placeholderText={phText}/>
                                    ))}
                                    </>
                                )}
                            </div>
                            { jogo.reveladas.length > 0 &&
                                <div className='flex flex-row justify-evenly w-full md:max-w-fit p-2 gap-2 bg-[#005500] rounded-bl-2xl'>
                                    { jogo.reveladas.map((carta, index) => (
                                        <Card key={index} carta={carta} draggable={false}
                                            opcaoResposta={opcoesResposta.includes(index)}
                                            aoEscolher={() => sala.responder(carta.name)}/>
                                    ))}
                                </div>
                            }
                        </div>
                    
                        <button className='material-symbols-outlined
                            w-fit aspect-square rounded-bl-full
                            cursor-pointer bg-[#cc2222] text-white
                            flex flex-row items-center justify-center
                            pl-3 pb-3 pt-1 pr-1 z-50' onClick={() => sala.sair()}>
                            logout
                        </button>
                    </div>
                </div>

                <div className="flex flex-col items-center justify-start pt-2 gap-2 pl-5 pr-5 w-full h-full text-white">

                    {/* Quem está na partida, de quem é a vez e quem já foi eliminado */}
                    <div className='flex flex-row flex-wrap items-center justify-center gap-2 text-sm'>
                        { jogo.jogadores.map(j => (
                            <span key={j.id} className='px-3 py-1 rounded-full'
                                style={{ backgroundColor: j.naVez ? '#00aa00' : '#005500', opacity: j.saiu ? 0.5 : 1 }}>
                                {j.apelido}{j.euMesmo ? ' (você)' : ''}{j.eliminado ? ' · eliminado' : ''}{j.saiu ? ' · saiu' : ''}
                            </span>
                        ))}
                    </div>

                    { jogo.fim ? (
                        <div className='flex flex-col items-center gap-3'>
                            <h2 className="text-3xl font-bold">
                                {jogo.fim.vencedor ? `${jogo.fim.vencedor.apelido} desvendou o crime!` : 'Ninguém desvendou o crime.'}
                            </h2>
                            <p>O crime foi:</p>
                            <div className='flex flex-row items-center justify-center gap-3'>
                                { jogo.fim.crime.map(carta => (
                                    <Card key={carta.name} carta={carta} draggable={false}/>
                                ))}
                            </div>
                        </div>
                    ) : (
                    <>
                        {/* O texto de cima: instruções na minha vez; o status enviado pelo servidor nas demais */}
                        <h2 className="text-2xl font-bold">
                            {
                                jogo.minhaVez ?
                                    !jogo.palpiteFeito ?
                                        palpitePronto ? 'Perguntar para:' : 'Faça um palpite:'
                                    : jogo.etapa === 'respondendo' ? `Aguardando ${jogo.alvo?.apelido ?? 'o jogador'}`
                                    : jogo.etapa === 'confirmando' ? `${jogo.cartaRecebida?.de?.apelido ?? 'Um jogador'} TEM uma das cartas`
                                    : jogo.podeDecidir ? 'NÃO TEM. Ninguém mais para perguntar:'
                                    : 'NÃO TEM. Perguntar para:'
                                : sala.status
                            }
                        </h2>

                        <div className='flex flex-row items-center justify-center w-fit gap-3'>
                            { jogo.minhaVez ? (
                                <>
                                { palpitePronto ? (
                                    <>
                                    { jogo.etapa === 'palpite' || (jogo.etapa === 'perguntando' && !jogo.podeDecidir) ? (
                                        <>
                                        { outrosJogadores.filter(j => !j.consultado).map(j => (
                                            <button key={j.id} className='w-31 aspect-square p-4
                                                bg-[#006600] text-xl text-wrap
                                                cursor-pointer rounded-3xl
                                                flex flex-row justify-center items-center
                                                disabled:bg-gray-500'
                                                disabled={sala.ocupado}
                                                onClick={() => perguntarPara(j.id)}>
                                                {j.apelido}{j.saiu ? ' (saiu)' : ''}
                                            </button>
                                        ))}
                                        </>
                                    ) : jogo.etapa === 'confirmando' && jogo.cartaRecebida ? (
                                        <div className='flex flex-row w-full h-full items-center justify-center gap-2 z-30'>
                                            <Card carta={jogo.cartaRecebida.carta} draggable={false}/>
                                            <button className='w-fit aspect-square pl-7.5 pr-7.5 pt-1 pb-1 bg-[#006600] rounded-2xl cursor-pointer text-2xl'
                                                disabled={sala.ocupado}
                                                onClick={() => sala.confirmar()}>
                                                OK
                                            </button>
                                        </div>
                                    ) : jogo.podeDecidir ? (
                                        <>
                                        <button className='w-31 aspect-square p-4
                                            bg-[#006600] text-xl text-wrap
                                            cursor-pointer rounded-3xl
                                            flex flex-row justify-center items-center'
                                            disabled={sala.ocupado}
                                            onClick={() => sala.acusar()}>
                                            Acusar
                                        </button>
                                        <button className='w-31 aspect-square p-4
                                            bg-[#cc2222] text-xl text-wrap
                                            cursor-pointer rounded-3xl
                                            flex flex-row justify-center items-center'
                                            disabled={sala.ocupado}
                                            onClick={() => sala.cancelar()}>
                                            Cancelar
                                        </button>
                                        </>
                                    ) : null }
                                    </>
                                ) : (
                                    <>
                                    { palpite.map(({type, card}, index) => (
                                        <div
                                            key={index}
                                            onDragOver={(e) => {
                                                e.preventDefault()
                                                e.dataTransfer.dropEffect = "copy"
                                            }}
                                            onDrop={(e) => {
                                                receberCartaPalpite(e, index)
                                            }}
                                        >
                                            <Card key={index} draggable={false} carta={card} placeholderText={type}/>
                                        </div>
                                    ))}
                                    </>
                                )}
                                </>
                            ) : null}
                        </div>

                        { jogo.euEliminado && !jogo.fim && (
                            <p className='text-sm text-white/80'>Você foi eliminado, mas continua respondendo às perguntas dos outros.</p>
                        )}
                    </>
                    )}

                </div>

                {sala.erro && (
                    <p className="text-red-500" role="alert">
                        {sala.erro}
                    </p>
                )}
                {!sala.conectado && (
                    <p className="text-yellow-300 text-sm">Reconectando…</p>
                )}

                {/* Últimos avisos enviados pelo servidor (eventos "status") */}
                {/* <ul className='text-xs text-white/70 pb-1'>
                    { sala.historico.slice(-3).map((texto, i) => <li key={i}>{texto}</li>) }
                </ul> */}

            </div>


            {/* HAND */}
            <Hand baralhoPessoal={baralhoPessoal} setBaralhoPessoal={setBaralhoPessoal}
                montes={montes} setMontes={setMontes} popUpMao={popUpMao} setPopUpMao={setPopUpMao}
                montePrincipal={montePrincipal} tags={tags} setTags={setTags}/>


        </div>
    )
}
