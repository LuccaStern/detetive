'use client'

import React from 'react'
import type { SalaHook } from '@/hooks/useSala'
import type { ResumoSala } from '@/lib/salas/tipos'
import { CardType } from '@/types/types'

const MIN_PARA_INICIAR = 3 // mesmo valor de lib/salas/servico.ts

const campo = 'border rounded w-full pl-2 pt-1 pb-1 pr-2 bg-white text-black'
const botao = 'bg-[#006600] hover:bg-[#008800] disabled:bg-gray-500 rounded cursor-pointer disabled:cursor-wait text-xl p-2'

export default function Lobby({ sala, setBaralhoPessoal }: { sala: SalaHook, setBaralhoPessoal: React.Dispatch<React.SetStateAction<CardType[]>> }) {

    const [apelido, setApelido] = React.useState('')
    const [senha, setSenha] = React.useState('')
    const [capacidade, setCapacidade] = React.useState<3 | 4>(4)
    const [codigo, setCodigo] = React.useState('')
    const [abertas, setAbertas] = React.useState<ResumoSala[]>([])
    const [criarSala, setCriarSala] = React.useState(false)
    const [entrarSala, setEntrarSala] = React.useState(false)
    const [temSenha, setTemSenha] = React.useState(false)
    
    const emSala = sala.visao !== null // já estou numa sala (esperando começar)

    // Lista as salas abertas de tempos em tempos enquanto a pessoa ainda não está numa sala.
    React.useEffect(() => {
        if (emSala) return
        let ativo = true
        async function atualizar() {
            try {
                const resposta = await fetch('/api/salas', { cache: 'no-store' })
                if (resposta.ok && ativo) setAbertas((await resposta.json()).salas as ResumoSala[])
            } catch {
                // sem rede: tenta de novo no próximo ciclo
            }
        }
        atualizar()
        const timer = setInterval(atualizar, 4000)
        return () => { ativo = false; clearInterval(timer) }
    }, [emSala])

    return (
        <div className="flex flex-col items-center justify-start w-screen min-h-screen gap-6 p-4 pb-1 text-white">
            <img src="/logo.png" className="max-w-92 w-full" alt="Logo do Detetive" />

            <div className="flex flex-row items-center justify-center w-full h-100">
                { !emSala ? (
                    <div className="flex flex-col md:flex-row gap-6 w-full max-w-4xl items-center justify-center">

                        { (criarSala || entrarSala) ? (
                            <>
                            { criarSala ? (
                                <div className="bg-[#004400] rounded-4xl p-6 flex flex-col gap-3 w-full h-full md:w-115">
                                    <label className="font-bold text-2xl" htmlFor="apelido">Seu apelido</label>
                                    <input id="apelido" className={campo} maxLength={20} value={apelido}
                                        onChange={(e) => setApelido(e.target.value)} placeholder="Como você quer ser chamado?" />

                                    <h3 className="font-bold text-2xl mt-2">Criar sala</h3>
                                    <select className={campo} value={capacidade} onChange={(e) => setCapacidade(Number(e.target.value) === 3 ? 3 : 4)}>
                                        <option value={3}>3 jogadores</option>
                                        <option value={4}>4 jogadores</option>
                                    </select>
                                    <input className={campo} type="password" maxLength={64} value={senha}
                                        onChange={(e) => setSenha(e.target.value)} placeholder="Senha (opcional)" />
                                    
                                    <div className="flex flex-row gap-3 items-center justify-center">
                                        <button className="bg-[#cc2222] rounded cursor-pointer text-xl p-2 px-4 w-full" onClick={() => setCriarSala(false)}>Voltar</button>
                                        <button className={botao + ' w-full text-nowrap'} disabled={sala.ocupado || !apelido.trim()}
                                            onClick={() => sala.criarSala(apelido, capacidade, senha || undefined)}>
                                            Criar sala
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="bg-[#004400] rounded-4xl p-6 flex flex-col gap-3 w-full h-full md:w-115">
                                    <label className="font-bold text-2xl" htmlFor="apelido">Seu apelido</label>
                                    <input id="apelido" className={campo} maxLength={20} value={apelido}
                                        onChange={(e) => setApelido(e.target.value)} placeholder="Como você quer ser chamado?" />

                                    { temSenha && (
                                        <input className={campo} type="password" maxLength={64} value={senha}
                                        onChange={(e) => setSenha(e.target.value)} placeholder="Senha" />
                                    )}
                                    
                                    
                                    <div className="flex flex-row gap-3 items-center justify-center">
                                        <button className="bg-[#cc2222] rounded cursor-pointer text-xl p-2 px-4 w-full"
                                            onClick={() => {
                                                setEntrarSala(false); setCodigo(''); setTemSenha(false); setSenha('')
                                            }}>
                                            Voltar
                                        </button>
                                        <button className={botao + ' w-full text-nowrap'} disabled={sala.ocupado || !apelido.trim() || (temSenha && !senha.trim())}
                                            onClick={() => sala.entrar(codigo, apelido, senha || undefined)}>
                                            Entrar na sala
                                        </button>
                                    </div>
                                </div>
                            )}
                            </>
                            
                        ) : (
                            <div className="bg-[#004400] rounded-4xl p-6 px-2 flex flex-col items-center justify-between gap-3 w-full h-full md:w-115 aspect-4/3">
                                <h3 className="font-bold text-2xl ml-8 mr-8">Entrar em uma sala</h3>
                                {/* <p className="text-sm text-white/70">Se a sala tiver senha, digite-a no campo de senha ao lado antes de entrar.</p> */}

                                <div className="flex flex-row flex-wrap gap-2 items-center justify-center max-h-60 overflow-y-auto">
                                    { abertas.length === 0 && <p className="text-white/70">Nenhuma sala aberta no momento.</p> }
                                    { abertas.filter((s) => s.codigo.startsWith(codigo.toUpperCase())).map((s) => (
                                        <div key={s.codigo} className="flex flex-row items-center justify-between gap-2 bg-[#005500] rounded p-2 w-52.5">
                                            <span className="font-mono text-xl text-nowrap">{s.codigo}{s.temSenha ? '🔒' : ''}</span>
                                            <div className="flex flex-row items-center justify-center gap-2 w-fit">
                                                
                                                <span>{s.jogadores}/{s.capacidade}</span>
                                                <button className="bg-[#006600] rounded px-3 cursor-pointer disabled:bg-gray-500"
                                                    // onClick={() => sala.entrar(s.codigo, apelido, senha || undefined)}
                                                    onClick={() => {setEntrarSala(true); setCodigo(s.codigo); setTemSenha(s.temSenha)}}>
                                                    Entrar
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div className="flex flex-row gap-2 mt-2">
                                    <input className={campo + ' font-mono uppercase'} maxLength={8} value={codigo}
                                        onChange={(e) => setCodigo(e.target.value)} placeholder="Pesquisar sala" />
                                    <button className={botao + ' px-4 text-nowrap'}
                                        onClick={() => setCriarSala(true)}>
                                        Criar Sala
                                    </button>
                                </div>
                            </div>
                            //sala.entrar(codigo, apelido, senha || undefined)
                        )}
                        

                        
                    </div>
                ) : (
                    <div className="bg-[#004400] rounded-4xl p-6 flex flex-col items-center gap-4 w-full max-w-xl" style={{ boxShadow: '0 10px 50px 10px #00ff00' }}>
                        <p>Código da sala (passe para os outros jogadores):</p>
                        <p className="font-mono text-5xl tracking-widest">{sala.visao!.codigo}</p>
                        <p>{sala.visao!.jogadores.length}/{sala.visao!.capacidade} jogadores{sala.visao!.temSenha ? ' · com senha' : ''}</p>

                        <ul className="flex flex-col gap-1 w-full">
                            { sala.visao!.jogadores.map((j) => (
                                <li key={j.id} className="bg-[#005500] rounded px-3 py-1">{j.apelido}{j.euMesmo ? ' (você)' : ''}</li>
                            ))}
                        </ul>

                        <p className="h-6 text-white/80">{sala.status}</p>

                        <div className="flex flex-row gap-3 w-full">
                            <button className={botao + ' w-full'} disabled={sala.ocupado || sala.visao!.jogadores.length < MIN_PARA_INICIAR}
                                onClick={() => {
                                    setBaralhoPessoal(prev => {
                                        const newBaralho = [...prev]
                                        newBaralho.map((c) => {
                                            c.place = 'Mão'
                                        })
                                        return newBaralho
                                    });
                                    sala.iniciar()
                                }}>
                                { sala.visao!.jogadores.length < MIN_PARA_INICIAR ? `Aguardando jogadores (mínimo ${MIN_PARA_INICIAR})` : 'Iniciar partida' }
                            </button>
                            <button className="bg-[#cc2222] rounded cursor-pointer text-xl p-2 px-4" onClick={() => sala.sair()}>Sair</button>
                        </div>
                    </div>
                )}
                
            </div>

            { sala.erro && <p className="text-red-400 text-lg" role="alert">{sala.erro}</p> }
            { emSala && !sala.conectado && <p className="text-yellow-300 text-sm">Reconectando…</p> }
        </div>
    )
}
