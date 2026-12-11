// E-mail de aviso de aplicação nova na Mentoria (vai pra equipe, não pra candidata).
//
// aplicacaoEmail(a) é o texto de hoje, movido sem mudanças de api/nova-aplicacao.js: é o
// que sai enquanto o aviso estiver no padrão. dadosAplicacao(a) são as variáveis que o
// aviso editado no Hub pode usar.

export const DASHBOARD_URL = 'https://metodoavva.com/admin/mentoria'

const esc = (v) => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const resumo = (v, max = 400) => {
  const s = String(v ?? '').trim()
  return s.length > max ? s.slice(0, max).trimEnd() + '…' : s
}

const linha = (label, valor) => `
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #eee7df;color:#8a7a72;font-size:13px;width:38%;vertical-align:top">${label}</td>
      <td style="padding:10px 0;border-bottom:1px solid #eee7df;color:#4C362D;font-size:15px;font-weight:500;vertical-align:top">${esc(valor) || '—'}</td>
    </tr>`

// A tabela com as respostas, pronta pra entrar no e-mail (variável {{tabela}})
export const tabelaAplicacao = (a) => `
        <table style="width:100%;border-collapse:collapse">
          ${linha('Nicho', a.nicho)}
          ${linha('Tempo de atuação', a.tempo_atuacao)}
          ${linha('Faturamento atual', a.faturamento_atual)}
          ${linha('Objetivo em 6 meses', a.objetivo_faturamento)}
          ${linha('Preço do produto principal', a.preco_produto_principal)}
          ${linha('Momento atual', a.momento_atual)}
          ${linha('WhatsApp', a.whatsapp)}
          ${linha('E-mail', a.email)}
          ${linha('Instagram', a.instagram)}
        </table>`

export function dadosAplicacao(a) {
  return {
    nome: a.nome || '',
    origem: a.origem === 'ingrid' ? 'Ingrid' : 'Flora',
    email: a.email || '',
    whatsapp: a.whatsapp || '',
    instagram: a.instagram || '',
    nicho: a.nicho || '',
    tempo_atuacao: a.tempo_atuacao || '',
    faturamento: a.faturamento_atual || '',
    objetivo: a.objetivo_faturamento || '',
    preco_produto: a.preco_produto_principal || '',
    momento: a.momento_atual || '',
    o_que_trava: resumo(a.o_que_trava),
    tabela: tabelaAplicacao(a),
    link_dashboard: DASHBOARD_URL,
  }
}

export function aplicacaoEmail(a) {
  const origem = a.origem === 'ingrid' ? 'Ingrid' : 'Flora'

  const html = `
  <div style="margin:0;padding:32px 16px;background:#F7F4F0;font-family:Inter,-apple-system,Segoe UI,Helvetica,Arial,sans-serif">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #eee7df;border-radius:20px;overflow:hidden">
      <div style="padding:28px 32px;background:#0C4747">
        <div style="font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#D4B99A;font-weight:600;margin-bottom:8px">Mentoria Avva · via ${origem}</div>
        <div style="font-size:24px;line-height:1.2;color:#F7F4F0;font-weight:600">Nova aplicação de ${esc(a.nome)}</div>
      </div>
      <div style="padding:24px 32px">
        <table style="width:100%;border-collapse:collapse">
          ${linha('Nicho', a.nicho)}
          ${linha('Tempo de atuação', a.tempo_atuacao)}
          ${linha('Faturamento atual', a.faturamento_atual)}
          ${linha('Objetivo em 6 meses', a.objetivo_faturamento)}
          ${linha('Preço do produto principal', a.preco_produto_principal)}
          ${linha('Momento atual', a.momento_atual)}
          ${linha('WhatsApp', a.whatsapp)}
          ${linha('E-mail', a.email)}
          ${linha('Instagram', a.instagram)}
        </table>
        <div style="margin-top:22px;padding:16px 18px;background:#F7F4F0;border-left:3px solid #965E41;border-radius:10px">
          <div style="font-size:12px;color:#965E41;font-weight:600;margin-bottom:6px">O que está travando o crescimento</div>
          <div style="font-size:14px;line-height:1.6;color:#4C362D;white-space:pre-wrap">${esc(resumo(a.o_que_trava))}</div>
        </div>
        <a href="${DASHBOARD_URL}" style="display:inline-block;margin-top:24px;padding:14px 24px;background:#965E41;color:#F7F4F0;text-decoration:none;border-radius:100px;font-weight:600;font-size:15px">Abrir no dashboard →</a>
      </div>
      <div style="padding:16px 32px;border-top:1px solid #eee7df;font-size:12px;color:#8a7a72">
        Responder este e-mail responde direto para a candidata.
      </div>
    </div>
  </div>`

  const text = [
    `Nova aplicação de ${a.nome} (via ${origem})`,
    `Nicho: ${a.nicho}`,
    `Faturamento: ${a.faturamento_atual}`,
    `WhatsApp: ${a.whatsapp}`,
    `E-mail: ${a.email}`,
    `Instagram: ${a.instagram}`,
    '',
    `Dashboard: ${DASHBOARD_URL}`,
  ].join('\n')

  return { subject: `Nova aplicação: ${a.nome} · ${a.faturamento_atual}`, html, text }
}
