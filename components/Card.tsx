"use client"

import { CardType } from "@/types/types"
import React from "react"

export default function Card(props: {
    carta?: CardType,
    draggable: boolean,
    tag?: string,
    tags?: string[],
    placeholderText?: string
    opcaoResposta?: boolean
    /** Chamado ao clicar numa carta destacada (opção de resposta): quem responde ao servidor é a página. */
    aoEscolher?: () => void
}) {

    const [tag, setTag] = React.useState(props.tag ? props.tag : '#000')
    const [showTag, setShowTag] = React.useState(false)

    React.useEffect(() => {
        if (props.tags && props.tag) {
            if (!props.tags.includes(tag)) {
                setShowTag(false)
            }
        }
    }, [props.tags])

    return (
        <>
        { props.carta ? (
            <div draggable={props.draggable}
                onDragStart={(e) => {
                    e.dataTransfer.setData(
                        "application/json",
                        JSON.stringify({
                            type: "card",
                            name: props.carta!.name
                        })
                    )

                    e.dataTransfer.effectAllowed = "copyMove"
                }}
                className={`flex flex-col justify-center items-center
                    bg-white text-black rounded-lg shadow
                    h-32 aspect-3/4${ props.draggable ? ' cursor-grab active:cursor-grabbing' : props.opcaoResposta ? ' cursor-pointer' : ' cursor-default'}`}
                style={{
                    border: `solid ${showTag ? `3px ${tag}` : '1px black'}`,
                    boxShadow: `${ props.opcaoResposta ? '0 0 2px 4px yellow': ''}`
                }} 
                onContextMenu={(e) => {
                    e.preventDefault()
                    if (props.tags && props.tag && props.tags.length > 0) {
                        if (tag != props.tag) {
                            setTag(props.tag)
                            if (!showTag) {
                                setShowTag(true)
                            }
                        } else {
                            setShowTag(prev => !prev)
                        }
                    }
                }}
                onClick={() => {
                    if (props.opcaoResposta && props.aoEscolher) {
                        props.aoEscolher()
                    }
                }}>
                <img className="w-full h-full object-fit rounded-lg" src={`cards/${props.carta.type}/${props.carta.name}.jpg`} alt={props.carta.name} />
                
                {/* <p className="font-bold text-center">
                    {props.carta.name}
                </p>

                <p className="text-sm text-gray-500">
                    {props.carta.type}
                </p> */}
            </div>
        ) : (
            <div className="flex flex-col justify-center items-center
                bg-white/20 text-white rounded-lg border-2 border-dashed
                border-white/50 h-32 aspect-3/4 shrink-0">

                <p className={`text-center ${props.placeholderText ? 'text-xl' : 'text-sm'}`}>
                    { props.placeholderText ? props.placeholderText : 'Arraste uma carta para cá'}
                </p>

            </div>
        )}
        </>
        
    )
}
/*



*/