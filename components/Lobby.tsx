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
        <div className="flex flex-col items-center justify-center w-screen min-h-screen gap-6 p-4 text-white">
            <img src="/logo.png" className="max-w-92 w-full" alt="Logo do Detetive" />

            { !emSala ? (
                <div className="flex flex-col md:flex-row gap-6 w-full max-w-4xl">

                    <div className="bg-[#004400] rounded-4xl p-6 flex flex-col gap-3 w-full" style={{ boxShadow: '0 10px 50px 10px #00ff00' }}>
                        <label className="font-bold" htmlFor="apelido">Seu apelido</label>
                        <input id="apelido" className={campo} maxLength={20} value={apelido}
                            onChange={(e) => setApelido(e.target.value)} placeholder="Como você quer ser chamado?" />

                        <h3 className="font-bold text-2xl mt-2">Criar sala</h3>
                        <select className={campo} value={capacidade} onChange={(e) => setCapacidade(Number(e.target.value) === 3 ? 3 : 4)}>
                            <option value={3}>3 jogadores</option>
                            <option value={4}>4 jogadores</option>
                        </select>
                        <input className={campo} type="password" maxLength={64} value={senha}
                            onChange={(e) => setSenha(e.target.value)} placeholder="Senha (opcional)" />
                        <button className={botao} disabled={sala.ocupado || !apelido.trim()}
                            onClick={() => sala.criarSala(apelido, capacidade, senha || undefined)}>
                            Criar sala
                        </button>
                    </div>

                    <div className="bg-[#004400] rounded-4xl p-6 flex flex-col gap-3 w-full" style={{ boxShadow: '0 10px 50px 10px #00ff00' }}>
                        <h3 className="font-bold text-2xl">Entrar em uma sala</h3>
                        <p className="text-sm text-white/70">Se a sala tiver senha, digite-a no campo de senha ao lado antes de entrar.</p>

                        <div className="flex flex-col gap-2 max-h-60 overflow-y-auto">
                            { abertas.length === 0 && <p className="text-white/70">Nenhuma sala aberta no momento.</p> }
                            { abertas.map((s) => (
                                <div key={s.codigo} className="flex flex-row items-center justify-between gap-2 bg-[#005500] rounded p-2">
                                    <span className="font-mono text-xl">{s.codigo}{s.temSenha ? ' 🔒' : ''}</span>
                                    <span>{s.jogadores}/{s.capacidade}</span>
                                    <button className="bg-[#006600] rounded px-3 cursor-pointer disabled:bg-gray-500"
                                        disabled={sala.ocupado || !apelido.trim()}
                                        onClick={() => sala.entrar(s.codigo, apelido, senha || undefined)}>
                                        Entrar
                                    </button>
                                </div>
                            ))}
                        </div>

                        <div className="flex flex-row gap-2 mt-2">
                            <input className={campo + ' font-mono uppercase'} maxLength={8} value={codigo}
                                onChange={(e) => setCodigo(e.target.value)} placeholder="Ou digite o código" />
                            <button className={botao + ' px-4'} disabled={sala.ocupado || !apelido.trim() || !codigo.trim()}
                                onClick={() => sala.entrar(codigo, apelido, senha || undefined)}>
                                Entrar
                            </button>
                        </div>
                    </div>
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

            { sala.erro && <p className="text-red-400 text-lg" role="alert">{sala.erro}</p> }
            { emSala && !sala.conectado && <p className="text-yellow-300 text-sm">Reconectando…</p> }
        </div>
    )
}
