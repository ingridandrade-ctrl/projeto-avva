// Configurações públicas do Acervo (acervo_config com publico = true), lidas pela
// área das alunas. Uma leitura por sessão, compartilhada entre as telas.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'

let cache = null
let pedido = null

export function carregarConfigPublica() {
  if (cache) return Promise.resolve(cache)
  if (!pedido) {
    pedido = supabase.from('acervo_config').select('chave, valor').eq('publico', true)
      .then(({ data }) => { cache = Object.fromEntries((data || []).map(x => [x.chave, x.valor])); return cache })
      .catch(() => { pedido = null; return {} })
  }
  return pedido
}

export function useConfigPublica() {
  const [config, setConfig] = useState(() => cache || {})
  useEffect(() => {
    let vivo = true
    carregarConfigPublica().then(c => { if (vivo) setConfig(c) })
    return () => { vivo = false }
  }, [])
  return config
}

// Chaves que ligam ou desligam partes da área das alunas. Valor 'sim' liga.
export const CHAVE_ADAPTAR_PAGINAS = 'adaptar_paginas'
export const ligado = (config, chave) => config?.[chave] === 'sim'
