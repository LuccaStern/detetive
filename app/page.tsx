
'use client'

import PopUpMao from '@/components/PopUpMao'
import Card from '@/components/Card'
import Hand from '@/components/Hand'
import { CardType, PalpiteType, PerguntaType } from '@/types/types'
import CardsJSON from '@/data/cards.json'
import React from 'react'
import ordernarCartas from '@/utils/ordernarCartas'

export default function Home() {

    const [baralhoPessoal, setBaralhoPessoal] = React.useState<CardType[]>(CardsJSON.cards)

    // Dados temporários para testar o multiplayer
    const roomId = 'sala123'
    const playerId = 'jogador1'

    const playerIds = [
        'jogador1',
        'jogador2',
        'jogador3',
        'jogador4'
    ]

    const [iniciada, setIniciada] = React.useState(false)
    const [carregando, setCarregando] = React.useState(false)
    const [erro, setErro] = React.useState<string | null>(null)

    const [montes, setMontes] = React.useState([{name: "Mão", colapsed: false}] as {name: string, colapsed: boolean}[])  
    const [montePrincipal, setMontePrincipal] = React.useState('Mão')

    const [tags, setTags] = React.useState([] as string[])

    const [reveladas, setReveladas] = React.useState([] as CardType[])

    const [palpite, setPalpite] = React.useState([
        {type: "Local", card: undefined as CardType | undefined}, // index 1 é sempre local
        {type: "Arma", card: undefined as CardType | undefined}, // index 2 é sempre arma
        {type: "Pessoa", card: undefined as CardType | undefined} // index 3 é sempre pessoa
    ] as PalpiteType)
    const [palpiteCompleto, setPalpiteCompleto] = React.useState(false)
    const [palpiteFeito, setPalpiteFeito] = React.useState(false)
    const [respostaDoPalpite, setRespostaDoPalpite] = React.useState(null as boolean | null)
    const [jogadoresConsultados, setJogadoresConsultados] = React.useState([] as string[])

    const [pergunta, setPergunta] = React.useState(null as PerguntaType | null)
    /* PERGUNTA PLACEHOLDER
        {
            jogadorOrigem: 'a',
            jogadorAlvo: 'b',
            palpite: [
                {type: "Local", card: {name: "Floricultura", type: "local", place: "pergunta"} as CardType | undefined}, // index 1 é sempre local
                {type: "Arma", card: {name: "Faca", type: "arma", place: "pergunta"} as CardType | undefined}, // index 2 é sempre arma
                {type: "Pessoa", card: {name: "Sargento", type: "pessoa", place: "pergunta"} as CardType | undefined} // index 3 é sempre pessoa
            ]
        }
    */
    const [opcoesResposta, setOpcoesResposta] = React.useState([] as number[])



    const [minhaVez, setMinhaVez] = React.useState(true)

    const [popUpMao, setPopUpMao] = React.useState({show: false, add: true, monteAtual: ''} as {show: boolean, add: boolean | null, monteAtual: string})

    async function iniciarPartida() {
        if (carregando || iniciada) return

        setCarregando(true)
        setErro(null)

        try {
            const response = await fetch('/api/partida', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    roomId,
                    playerId,
                    playerIds
                })
            })

            const data = await response.json()

            if (!response.ok) {
                throw new Error(data.error || 'Erro ao iniciar partida.')
            }
            
            setReveladas(ordernarCartas((data.cartas as CardType[]).concat(data.excedentes as CardType[])))
            setIniciada(true)

        } catch (error) {
            setErro(
                error instanceof Error
                    ? error.message
                    : 'Erro inesperado.'
            )
        } finally {
            setCarregando(false)
        }
    }
    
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
        setPalpite(prev =>
            prev.map((item, i) =>
                i === index
                    ? { ...item, card: { ...carta } }
                    : item
            )
        )
    }

    React.useEffect(() => {
        let palpiteCompleto = true
        palpite.map((p) => {if (!p.card) palpiteCompleto = false})
        setPalpiteCompleto(palpiteCompleto)
    }, [palpite])

    React.useEffect(() => {
        const newOpcoesResposta = [] as number[]
        if (pergunta) {
            pergunta.palpite.map((p) => {
                reveladas.map((r, index) => {
                    if (p.card?.name === r.name) {
                        newOpcoesResposta.push(index)
                    }
                })
            })
            setOpcoesResposta(newOpcoesResposta)
        } else {
            setOpcoesResposta([])
        }
    }, [pergunta, reveladas])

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
                    <img src="/logo.png" className='max-w-92 w-0 md:w-full min-w-0' alt="Logo do Detetive" />
                    { reveladas.length > 0 &&
                        <div className='flex flex-row justify-evenly w-full md:max-w-fit p-2 gap-2 bg-[#005500] rounded-bl-2xl rounded-br-2xl md:rounded-br-none'>
                            { reveladas.map((carta, index) => (
                                <Card key={index} carta={carta} draggable={false} 
                                    opcaoResposta={opcoesResposta.includes(index)} setPergunta={setPergunta}/>
                            ))}
                        </div>
                    }
                </div>
                
                {!iniciada ? (
                    <button
                        onClick={iniciarPartida}
                        disabled={carregando}
                        className="bg-green-700 hover:bg-green-800 disabled:bg-gray-500 text-white font-bold px-8 py-4 rounded-xl cursor-pointer disabled:cursor-wait"
                    >
                        {carregando ? 'Iniciando partida...' : 'Iniciar Partida'}
                    </button>
                ) : (
                    <div className="flex flex-col items-center justify-evenly w-full h-full text-white">
                        
                        <h2 className="text-2xl font-bold">
                            { 
                                minhaVez ? 
                                    palpiteCompleto ? 
                                        palpiteFeito ?
                                            respostaDoPalpite != null ? `Jogador X ${respostaDoPalpite ? "TEM" :
                                                `NÃO TEM${ jogadoresConsultados.length < playerIds.length - 1 ? ". Perguntar para:" : ''}`}`
                                            : 'Aguardando jogador X'
                                        : 'Perguntar para:' 
                                    : 'Faça um palpite:' 
                                : `Jogador X está <ação>`
                            }
                        </h2>
                        
                        <div className='flex flex-row items-center justify-center w-fit gap-3'>
                            { minhaVez ? (
                                <>
                                { palpiteCompleto ? (
                                    <>
                                    { !palpiteFeito ? (
                                        <>
                                        { playerIds.filter(p => p != playerId).map((jogador, index) => { 
                                            if (!jogadoresConsultados.includes(jogador)) return (
                                                <button key={index} className='w-31 aspect-square p-4 
                                                    bg-[#006600] text-xl text-wrap
                                                    cursor-pointer rounded-3xl
                                                    flex flex-row justify-center items-center'
                                                    onClick={() => {
                                                        //fetch(`api/perguntar/${jogador}`)
                                                        if (index === 1) {
                                                            setPalpiteFeito(true)
                                                            setRespostaDoPalpite(false)
                                                            setJogadoresConsultados(prev => [...prev, jogador])
                                                        }
                                                    }}>
                                                    {jogador}
                                                </button>
                                            )
                                        })}
                                        </>
                                    ) : (
                                        <>
                                        { respostaDoPalpite != null && (
                                            <>
                                            { respostaDoPalpite ? (
                                                <div className='flex flex-col w-full h-full items-center justify-center gap-2 z-30'>
                                                    <Card carta={{name: "Floricultura", type: "local", place: "resposta"}} draggable={false}/>
                                                    <button className='w-fit pl-9 pr-9 pt-1 pb-1 bg-[#006600] rounded-2xl cursor-pointer'
                                                        onClick={() => {
                                                            //fetch(api/passarVez)
                                                            setMinhaVez(false)
                                                        }}>
                                                        OK
                                                    </button>
                                                </div>
                                            ) : (
                                                <>
                                                { jogadoresConsultados.length >= playerIds.length - 1 ? (
                                                    <>
                                                    <button className='w-31 aspect-square p-4 
                                                        bg-[#006600] text-xl text-wrap
                                                        cursor-pointer rounded-3xl
                                                        flex flex-row justify-center items-center'
                                                        onClick={() => {
                                                            //fetch(`api/acusar`)
                                                        }}>
                                                        Acusar
                                                    </button>
                                                    <button className='w-31 aspect-square p-4 
                                                        bg-[#cc2222] text-xl text-wrap
                                                        cursor-pointer rounded-3xl
                                                        flex flex-row justify-center items-center'
                                                        onClick={() => {
                                                            //fetch(`api/passarVez`)
                                                            setMinhaVez(false)
                                                        }}>
                                                        Cancelar
                                                    </button>
                                                    </>
                                                ) : (
                                                    <>
                                                    { playerIds.filter(p => p != playerId).map((jogador, index) => { 
                                                        if (!jogadoresConsultados.includes(jogador)) return (
                                                            <button key={index} className='w-31 aspect-square p-4 
                                                                bg-[#006600] text-xl text-wrap
                                                                cursor-pointer rounded-3xl
                                                                flex flex-row justify-center items-center'
                                                                onClick={() => {
                                                                    //fetch(`api/perguntar/${jogador}`)
                                                                    if (index === 0) {
                                                                        setRespostaDoPalpite(false)
                                                                        setJogadoresConsultados(prev => [...prev, jogador])
                                                                    }
                                                                }}>
                                                                {jogador}
                                                            </button>
                                                        )
                                                    })}
                                                    </>
                                                )}
                                                </>
                                            )}
                                            </>
                                        )}
                                        </>
                                    )}
                                    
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
                            ) :(
                                <>
                                { pergunta && (
                                    <>
                                    { pergunta.palpite.map(({type, card}, index) => (
                                        <Card key={index} draggable={false} carta={card} placeholderText={type}/>
                                    ))}
                                    </>
                                )}
                                </>
                            )}
                        </div>

                    </div>
                )}

                {erro && (
                    <p className="text-red-500">
                        {erro}
                    </p>
                )}

                

            </div>

            
            {/* HAND */}
            <Hand baralhoPessoal={baralhoPessoal} setBaralhoPessoal={setBaralhoPessoal}
                montes={montes} setMontes={setMontes} popUpMao={popUpMao} setPopUpMao={setPopUpMao}
                montePrincipal={montePrincipal} tags={tags} setTags={setTags}/>


        </div>
    )
}
