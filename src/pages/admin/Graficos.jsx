// Pecinhas visuais das métricas: gráfico de área, barras, rosca, variação e controle segmentado.
// Tudo SVG e CSS, sem biblioteca.
import { useId } from 'react'

const fmtPct = (n) => `${n > 0 ? '+' : ''}${Math.round(n)}%`

// Curva suave (Catmull-Rom → Bézier) pelos pontos
function caminho(pts) {
  if (pts.length < 2) return ''
  let d = `M ${pts[0][0]} ${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C ${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${p2[0]} ${p2[1]}`
  }
  return d
}

// Área suave. valores: números; rotulos: texto de cada ponto (pra dica ao passar o mouse)
export function Area({ valores, rotulos = [], altura = 120, cor = 'var(--a-teal)', formato = (v) => v, className = '' }) {
  const id = useId()
  const W = 600, H = 100, pad = 4
  const max = Math.max(1, ...valores)
  const n = Math.max(1, valores.length - 1)
  const pts = valores.map((v, i) => [(i / n) * W, H - pad - ((H - pad * 2) * v) / max])
  const linha = caminho(pts)
  const area = `${linha} L ${W} ${H} L 0 ${H} Z`
  const ult = pts[pts.length - 1]
  return (
    <div className={`gf-area ${className}`} style={{ height: altura }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={cor} stopOpacity="0.22" />
            <stop offset="100%" stopColor={cor} stopOpacity="0" />
          </linearGradient>
        </defs>
        {valores.length > 1 && <path d={area} fill={`url(#g${id})`} />}
        {valores.length > 1 && <path d={linha} fill="none" stroke={cor} strokeWidth="2.2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />}
      </svg>
      {ult && <i className="gf-area__ponto" style={{ left: `${(ult[0] / W) * 100}%`, top: `${(ult[1] / H) * 100}%`, background: cor }} />}
      <div className="gf-area__dicas">
        {valores.map((v, i) => <span key={i} title={`${rotulos[i] || ''}${rotulos[i] ? ': ' : ''}${formato(v)}`} />)}
      </div>
    </div>
  )
}

// Rótulos de eixo: até ~6 marcas, cada uma na posição do seu ponto
export function Eixo({ rotulos }) {
  const n = rotulos.length
  if (n < 2) return null
  const passo = Math.max(1, Math.ceil((n - 1) / 5))
  const marcas = []
  for (let i = 0; i < n - 1; i += passo) if (i <= n - 1 - passo / 2) marcas.push(i)
  marcas.push(n - 1)
  return (
    <div className="gf-eixo" aria-hidden="true">
      {marcas.map(i => <span key={i} style={{ left: `${(100 * i) / (n - 1)}%`, transform: i === 0 ? 'none' : i === n - 1 ? 'translateX(-100%)' : 'translateX(-50%)' }}>{rotulos[i]}</span>)}
    </div>
  )
}

// Barras finas e arredondadas (vendas por dia, por exemplo)
export function Barras({ valores, rotulos = [], altura = 56, cor = 'var(--a-accent)', formato = (v) => v }) {
  const max = Math.max(1, ...valores)
  return (
    <div className="gf-barras" style={{ height: altura }} aria-hidden="true">
      {valores.map((v, i) => (
        <span key={i} title={`${rotulos[i] || ''}${rotulos[i] ? ': ' : ''}${formato(v)}`}>
          <i style={{ height: `${Math.max(v ? 8 : 2, (100 * v) / max)}%`, background: v ? cor : 'var(--a-line)' }} />
        </span>
      ))}
    </div>
  )
}

// Rosca com legenda. fatias: [{ rotulo, valor, cor }]
export function Rosca({ fatias, tamanho = 132, centro }) {
  const total = fatias.reduce((t, f) => t + f.valor, 0) || 1
  const r = 40, c = 2 * Math.PI * r
  const inicio = fatias.map((_, i) => fatias.slice(0, i).reduce((t, f) => t + f.valor / total, 0))
  return (
    <div className="gf-rosca">
      <svg viewBox="0 0 100 100" width={tamanho} height={tamanho} aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--a-line-soft)" strokeWidth="12" />
        {fatias.map((f, i) => (
          <circle key={i} cx="50" cy="50" r={r} fill="none" stroke={f.cor} strokeWidth="12" strokeDasharray={`${(f.valor / total) * c} ${c}`} strokeDashoffset={-inicio[i] * c} transform="rotate(-90 50 50)" strokeLinecap="butt" />
        ))}
      </svg>
      {centro && <div className="gf-rosca__centro">{centro}</div>}
      <ul className="gf-rosca__legenda">
        {fatias.map((f, i) => <li key={i}><i style={{ background: f.cor }} /><span>{f.rotulo}</span><b>{Math.round((100 * f.valor) / total)}%</b></li>)}
      </ul>
    </div>
  )
}

// Variação em relação ao período anterior. inverso: subir é ruim (abandono, por exemplo)
export function Delta({ atual, anterior, inverso = false, sufixo = ' vs. período anterior' }) {
  if (anterior == null) return null
  if (!anterior) return atual ? <span className="gf-delta gf-delta--neutro">novo{sufixo}</span> : null
  const v = (100 * (atual - anterior)) / anterior
  const bom = inverso ? v < 0 : v > 0
  const tom = Math.abs(v) < 1 ? 'neutro' : bom ? 'bom' : 'ruim'
  return <span className={`gf-delta gf-delta--${tom}`} title={`antes: ${anterior}`}>{fmtPct(v)}{sufixo}</span>
}

// Controle segmentado (tipo iOS). opcoes: [{ valor, rotulo }]
export function Segmentado({ opcoes, valor, onChange, className = '' }) {
  const idx = Math.max(0, opcoes.findIndex(o => o.valor === valor))
  return (
    <div className={`gf-seg ${className}`} role="tablist" style={{ '--n': opcoes.length, '--i': idx }}>
      <i className="gf-seg__fundo" aria-hidden="true" />
      {opcoes.map(o => (
        <button key={String(o.valor)} type="button" role="tab" aria-selected={o.valor === valor} className={o.valor === valor ? 'is-on' : ''} onClick={() => onChange(o.valor)}>{o.rotulo}</button>
      ))}
    </div>
  )
}
