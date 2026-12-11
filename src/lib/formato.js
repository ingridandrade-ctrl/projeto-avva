// Formatação em pt-BR usada nas telas de métricas
export const brl = (n) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: Number(n) % 1 ? 2 : 0 }).format(Number(n) || 0)
export const inteiro = (n) => new Intl.NumberFormat('pt-BR').format(Math.round(Number(n) || 0))
export const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1).replace('.', ',')}%` : '—')
export const fmtDia = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
