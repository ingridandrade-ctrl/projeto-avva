// Andamento (Tarefas e Alterações): o que as telas do admin e os ganchos automáticos compartilham.
import { supabase } from './supabase'

const TZ = 'America/Sao_Paulo'

export const PRODUTO_LABEL = { acervo: 'Acervo', kit: 'Kit', mentoria: 'Mentoria' }

export const STATUS = [
  { id: 'a_fazer', label: 'A fazer' },
  { id: 'fazendo', label: 'Fazendo' },
  { id: 'esperando', label: 'Esperando' },
  { id: 'feito', label: 'Feito' },
]
export const STATUS_LABEL = Object.fromEntries(STATUS.map(s => [s.id, s.label]))

export const PRIORIDADES = [
  { id: 'baixa', label: 'Baixa' },
  { id: 'normal', label: 'Normal' },
  { id: 'alta', label: 'Alta' },
  { id: 'urgente', label: 'Urgente' },
]
export const PRIORIDADE_LABEL = Object.fromEntries(PRIORIDADES.map(p => [p.id, p.label]))
const PESO_PRIORIDADE = { urgente: 0, alta: 1, normal: 2, baixa: 3 }

export const RESPONSAVEIS = [
  { id: 'ingrid', label: 'Ingrid' },
  { id: 'flora', label: 'Flora' },
  { id: 'ambas', label: 'As duas' },
]
export const RESPONSAVEL_LABEL = { ...Object.fromEntries(RESPONSAVEIS.map(r => [r.id, r.label])), '': 'Sem responsável' }

export const REPETICOES = [
  { id: '', label: 'Não repete' },
  { id: 'diaria', label: 'Todo dia' },
  { id: 'semanal', label: 'Toda semana' },
  { id: 'quinzenal', label: 'A cada 15 dias' },
  { id: 'mensal', label: 'Todo mês' },
]
export const REPETICAO_LABEL = Object.fromEntries(REPETICOES.map(r => [r.id, r.label]))

// Tipos de alteração na linha do tempo. Os automáticos vêm do servidor e do cadastro;
// os manuais são os três que o documento pede: campanha subiu, decisão tomada, observação.
export const TIPO_MUDANCA = {
  venda: 'Venda',
  reembolso: 'Reembolso',
  anuncio: 'Anúncio novo',
  pagina: 'Página nova',
  importacao: 'Importação',
  preco: 'Preço',
  checkout: 'Checkout',
  status: 'Status da versão',
  versao: 'Versão',
  campanha: 'Campanha',
  decisao: 'Decisão',
  observacao: 'Observação',
  '': 'Mudança',
}
export const TIPOS_MANUAIS = [
  { id: 'campanha', label: 'Campanha subiu' },
  { id: 'decisao', label: 'Decisão tomada' },
  { id: 'observacao', label: 'Observação' },
  { id: '', label: 'Outra mudança' },
]

// ── Datas (sempre no fuso de Brasília, no formato AAAA-MM-DD) ──
export function hojeISO() {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  const g = k => p.find(x => x.type === k).value
  return `${g('year')}-${g('month')}-${g('day')}`
}
export function addDias(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
export function addMeses(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`)
  const dia = d.getUTCDate()
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n)
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(dia, ultimo))
  return d.toISOString().slice(0, 10)
}
// Próxima data de uma tarefa que se repete
export function proximaData(iso, repeticao) {
  if (!iso) return null
  if (repeticao === 'diaria') return addDias(iso, 1)
  if (repeticao === 'semanal') return addDias(iso, 7)
  if (repeticao === 'quinzenal') return addDias(iso, 14)
  if (repeticao === 'mensal') return addMeses(iso, 1)
  return null
}
// Domingo que fecha a semana de hoje (semana começa na segunda)
export function fimDaSemana(hoje = hojeISO()) {
  const d = new Date(`${hoje}T12:00:00Z`)
  const dow = d.getUTCDay() // 0 = domingo
  return addDias(hoje, dow === 0 ? 0 : 7 - dow)
}
export function fmtDia(iso) {
  if (!iso) return ''
  const d = new Date(`${iso}T12:00:00Z`)
  return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d).replace('.', '')
}
export function fmtDiaSemana(iso) {
  const d = new Date(`${iso}T12:00:00Z`)
  const t = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d).replace(/\./g, '')
  return t.charAt(0).toUpperCase() + t.slice(1)
}
export function fmtDataHora(iso) {
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(new Date(iso)).replace('.', '')
}
export function fmtHora(iso) {
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(new Date(iso))
}
// Dia (AAAA-MM-DD, em Brasília) de um timestamp
export function diaDe(iso) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(iso))
  const g = k => p.find(x => x.type === k).value
  return `${g('year')}-${g('month')}-${g('day')}`
}
export function rotuloDoDia(iso, hoje = hojeISO()) {
  if (iso === hoje) return 'Hoje'
  if (iso === addDias(hoje, -1)) return 'Ontem'
  if (iso === addDias(hoje, 1)) return 'Amanhã'
  return fmtDiaSemana(iso)
}

// Situação do prazo de uma tarefa aberta
export function prazoDe(t, hoje = hojeISO()) {
  if (!t.entrega || t.status === 'feito') return ''
  if (t.entrega < hoje) return 'atrasada'
  if (t.entrega === hoje) return 'hoje'
  if (t.entrega <= fimDaSemana(hoje)) return 'semana'
  return ''
}

// Ordem padrão: prazo mais perto primeiro, depois prioridade, depois a mais antiga
export function ordenarTarefas(lista) {
  return [...lista].sort((a, b) => {
    const ea = a.entrega || '9999', eb = b.entrega || '9999'
    if (ea !== eb) return ea < eb ? -1 : 1
    const pa = PESO_PRIORIDADE[a.prioridade] ?? 2, pb = PESO_PRIORIDADE[b.prioridade] ?? 2
    if (pa !== pb) return pa - pb
    return (a.ordem - b.ordem) || String(a.created_at).localeCompare(String(b.created_at))
  })
}

// Erro de "tabela não existe": a migração ainda não rodou neste banco
export const semMigracao = (error) => Boolean(error && /relation .* does not exist|schema cache|column .* does not exist/i.test(error.message || ''))
export const AVISO_MIGRACAO = 'Pra usar o Andamento, rode o arquivo supabase/migrations/20261211_andamento.sql no SQL Editor do Supabase.'

// Quem está logada, pra assinar o que ela faz
export const nomeDe = (profile, session) => profile?.name?.split(' ')[0] || profile?.email || session?.user?.email || ''

// Registra uma linha na linha do tempo. Nunca lança erro: o cadastro que chamou já deu certo,
// e um problema no registro não pode atrapalhar quem está trabalhando.
export async function registrarMudanca({ produto = 'acervo', tipo = '', o_que_mudou, por_que = '', antes = null, depois = null, ref = null, dados = null, quem = '', origem = 'automatico', versao = null }) {
  try {
    const texto = String(o_que_mudou || '').trim()
    if (!texto) return
    const { error } = await supabase.from('acervo_mudancas').insert({ produto, tipo, o_que_mudou: texto, por_que: String(por_que || ''), antes, depois, ref: ref == null ? null : String(ref), dados, quem, origem, versao })
    if (error) console.warn('linha do tempo:', error.message)
  } catch (e) {
    console.warn('linha do tempo:', e?.message || e)
  }
}
