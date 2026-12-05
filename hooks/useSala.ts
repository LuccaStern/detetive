'use client'

// Hook que liga a tela ao servidor:
//  - guarda a "sessão" (código da sala + token) na aba;
//  - mantém um EventSource aberto: o servidor EMPURRA o estado e os eventos (status, sua-vez, palpite, pergunta...);
//  - expõe funções para as jogadas (cada uma é um POST).

import React from 'react'
import { derivarEstado } from '@/lib/cliente/estado'
import type { PalpiteEntrada } from '@/lib/jogo/tipos'
import type { VisaoSala } from '@/lib/salas/tipos'

type Sessao = { codigo: string; jogadorId: string; token: string }

const CHAVE = 'detetive:sessao'

// sessionStorage (e não localStorage): cada ABA é um jogador. Assim dá para testar sozinho com duas abas.
function lerSessao(): Sessao | null {
    try {
        const bruto = sessionStorage.getItem(CHAVE)
        return bruto ? (JSON.parse(bruto) as Sessao) : null
    } catch {
        return null
    }
}

function guardarSessao(sessao: Sessao | null) {
    try {
        if (sessao) sessionStorage.setItem(CHAVE, JSON.stringify(sessao))
        else sessionStorage.removeItem(CHAVE)
    } catch {
        // navegação privada / armazenamento bloqueado: o jogo funciona, só não sobrevive ao F5
    }
}

export function useSala() {
    const [pronto, setPronto] = React.useState(false)
    const [sessao, setSessao] = React.useState<Sessao | null>(null)
    const [visao, setVisao] = React.useState<VisaoSala | null>(null)
    const [conectado, setConectado] = React.useState(false)
    const [ocupado, setOcupado] = React.useState(false)
    const [erro, setErro] = React.useState<string | null>(null)
    const [historico, setHistorico] = React.useState<string[]>([])

    // O estado vem por dois caminhos (resposta do POST e stream de eventos); a versão evita
    // que uma foto antiga, que chegou atrasada, desfaça uma mais nova.
    const aplicar = React.useCallback((nova: VisaoSala) => {
        setVisao(atual => (atual && atual.codigo === nova.codigo && nova.versao < atual.versao ? atual : nova))
    }, [])

    // 1) Ao abrir a página: recupera a sessão desta aba (sobrevive ao F5).
    React.useEffect(() => {
        setSessao(lerSessao())
        setPronto(true)
    }, [])

    // 2) Enquanto houver sessão: mantém o stream de eventos aberto.
    React.useEffect(() => {
        if (!sessao) return

        // EventSource não aceita cabeçalhos, por isso o token vai na URL (ver lib/http/handlers.ts).
        const fonte = new EventSource(`/api/salas/${encodeURIComponent(sessao.codigo)}/eventos?token=${encodeURIComponent(sessao.token)}`)

        const encerrar = (mensagem: string) => {
            fonte.close()
            guardarSessao(null)
            setSessao(null)
            setVisao(null)
            setConectado(false)
            setErro(mensagem)
        }

        fonte.onopen = () => setConectado(true)
        fonte.onerror = () => {
            setConectado(false)
            // CLOSED = o servidor respondeu 401/404 (sessão inválida ou sala inexistente): o navegador não tenta de novo.
            // CONNECTING = a conexão caiu (ou o servidor a encerrou de propósito): o navegador reconecta sozinho.
            if (fonte.readyState === EventSource.CLOSED) encerrar('Sua sessão expirou ou a sala não existe mais.')
        }

        // `estado` é a fonte da verdade: a visão completa deste jogador.
        fonte.addEventListener('estado', (e) => aplicar(JSON.parse((e as MessageEvent<string>).data) as VisaoSala))

        // Os demais eventos são avisos (para histórico, sons, notificações...).
        fonte.addEventListener('status', (e) => {
            const { texto } = JSON.parse((e as MessageEvent<string>).data) as { texto: string }
            setHistorico(anterior => [...anterior, texto].slice(-30))
        })

        // Eventos de controle enviados pelo servidor.
        fonte.addEventListener('erro', (e) => {
            const { mensagem } = JSON.parse((e as MessageEvent<string>).data) as { mensagem?: string }
            encerrar(mensagem ?? 'Conexão encerrada pelo servidor.')
        })
        fonte.addEventListener('sala-encerrada', () => encerrar('A sala foi encerrada.'))

        return () => fonte.close()
    }, [sessao, aplicar])

    // POST com JSON. Devolve os dados, ou null (e preenche `erro`) se o servidor recusou.
    async function chamar(caminho: string, corpo: object, token?: string) {
        setOcupado(true)
        setErro(null)
        try {
            const resposta = await fetch(caminho, {
                method: 'POST',
                headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
                body: JSON.stringify(corpo)
            })
            const dados = await resposta.json().catch(() => ({}))
            if (!resposta.ok) throw new Error(dados?.erro?.mensagem ?? 'Erro inesperado no servidor.')
            return dados
        } catch (e) {
            setErro(e instanceof Error ? e.message : 'Erro inesperado.')
            return null
        } finally {
            setOcupado(false)
        }
    }

    function abrirSessao(nova: Sessao) {
        guardarSessao(nova)
        setHistorico([])
        setSessao(nova)
    }

    async function criarSala(apelido: string, capacidade: 3 | 4, senha?: string) {
        const dados = await chamar('/api/salas', { apelido, capacidade, senha })
        if (dados) abrirSessao(dados as Sessao)
    }

    async function entrar(codigo: string, apelido: string, senha?: string) {
        const dados = await chamar(`/api/salas/${encodeURIComponent(codigo.trim())}/entrar`, { apelido, senha })
        if (dados) abrirSessao(dados as Sessao)
    }

    async function sair() {
        if (sessao) await chamar(`/api/salas/${encodeURIComponent(sessao.codigo)}/sair`, {}, sessao.token)
        // mesmo que o servidor recuse (sessão já inválida), esta aba deixa a sala
        guardarSessao(null)
        setSessao(null)
        setVisao(null)
        setConectado(false)
    }

    async function enviar(rota: 'iniciar' | 'acao', corpo: object) {
        if (!sessao) return
        const dados = await chamar(`/api/salas/${encodeURIComponent(sessao.codigo)}/${rota}`, corpo, sessao.token)
        if (dados?.visao) aplicar(dados.visao as VisaoSala) // atualiza já, sem esperar o próximo evento
    }

    const jogo = React.useMemo(() => derivarEstado(visao), [visao])

    return {
        pronto, sessao, visao, jogo, conectado, ocupado, erro, historico,
        status: visao?.status ?? '',
        limparErro: () => setErro(null),
        criarSala, entrar, sair,
        iniciar: () => enviar('iniciar', {}),
        // anuncia o palpite a todos assim que as três cartas estão escolhidas (ainda sem perguntar a ninguém)
        montarPalpite: (palpite: PalpiteEntrada) => enviar('acao', { tipo: 'montar', palpite }),
        perguntar: (alvo: string, palpite?: PalpiteEntrada) => enviar('acao', { tipo: 'perguntar', alvo, palpite }),
        responder: (carta: string) => enviar('acao', { tipo: 'responder', carta }),
        confirmar: () => enviar('acao', { tipo: 'confirmar' }),
        acusar: () => enviar('acao', { tipo: 'acusar' }),
        cancelar: () => enviar('acao', { tipo: 'cancelar' })
    }
}

export type SalaHook = ReturnType<typeof useSala>
