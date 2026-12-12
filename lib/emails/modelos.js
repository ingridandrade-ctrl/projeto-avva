// Catálogo dos e-mails automáticos editáveis no Hub.
//
// Aqui ficam as fases, os gatilhos (com as variáveis que cada um oferece e os dados de
// exemplo da prévia) e o texto padrão dos e-mails que existem hoje, escrito no formato
// de edição do Hub. Esse padrão é o ponto de partida de quem edita e o que "Restaurar
// padrão" devolve. O envio dos e-mails não editados continua usando as funções de
// lib/emails/acervo.js e lib/emails/mentoria.js, idênticas às de sempre.
//
// Sem dependências de servidor: é importado pelo navegador (prévia) e pelas funções da Vercel.

import { tabelaAplicacao, DASHBOARD_URL } from './mentoria.js'

export const FASES = [
  { id: 'boas_vindas', nome: 'Boas-vindas', descricao: 'Quem acabou de comprar ou de ser liberada.' },
  { id: 'leads', nome: 'Leads', descricao: 'Quem chegou no checkout e ainda não comprou.' },
  { id: 'alunas', nome: 'Alunas', descricao: 'Quem já está dentro.' },
  { id: 'equipe', nome: 'Equipe', descricao: 'Avisos internos pra Ingrid e Flora.' },
]

export const VARIAVEIS_COMUNS = [
  { id: 'oi', texto: 'Saudação: "Oiee, Nome!" ou só "Oiee!" quando não tem nome' },
  { id: 'nome', texto: 'Primeiro nome da pessoa' },
  { id: 'email', texto: 'E-mail da pessoa' },
  { id: 'site', texto: 'metodoavva.com' },
  { id: 'whatsapp', texto: 'Número do WhatsApp de suporte' },
  { id: 'link_whatsapp', texto: 'Link do WhatsApp de suporte' },
]

// Dados de exemplo da prévia do aviso da Mentoria, com a tabela já montada
function exemploAplicacao() {
  const a = { nome: 'Carla Menezes', origem: 'ingrid', email: 'carla@exemplo.com', whatsapp: '(11) 99999-0000', instagram: '@carla.menezes', nicho: 'Confeitaria artesanal', tempo_atuacao: '3 anos', faturamento_atual: 'R$ 8 mil/mês', objetivo_faturamento: 'R$ 20 mil/mês', preco_produto_principal: 'R$ 180', momento_atual: 'Vendendo só pelo Instagram, sem anúncio', o_que_trava: 'Não consigo manter constância nos posts e nunca rodei um anúncio. Sinto que dependo de indicação.' }
  return { nome: a.nome, origem: 'Ingrid', email: a.email, whatsapp: a.whatsapp, instagram: a.instagram, nicho: a.nicho, tempo_atuacao: a.tempo_atuacao, faturamento: a.faturamento_atual, objetivo: a.objetivo_faturamento, preco_produto: a.preco_produto_principal, momento: a.momento_atual, o_que_trava: a.o_que_trava, tabela: tabelaAplicacao(a), link_dashboard: DASHBOARD_URL, registro: a }
}

export const GATILHOS = {
  compra_aprovada: {
    nome: 'Compra aprovada',
    quando: 'Quando a Cakto aprova um pagamento do Acervo, ou quando você libera ou reenvia na mão em Alunas.',
    produto: 'acervo',
    variaveis: [...VARIAVEIS_COMUNS, { id: 'link_login', texto: 'Link de entrada (metodoavva.com/login)' }, { id: 'kit', texto: 'Se comprou o Kit junto (use em [se kit] ... [/se kit])' }],
    obrigatorias: ['link_login'],
    exemplo: { nome: 'Mariana Souza', email: 'mariana@exemplo.com', kit: true },
  },
  abandono: {
    nome: 'Carrinho abandonado',
    quando: 'Quando alguém abre o checkout da Cakto, deixa o e-mail e não paga.',
    produto: 'acervo',
    variaveis: [...VARIAVEIS_COMUNS, { id: 'link_checkout', texto: 'Link pra voltar ao checkout' }],
    obrigatorias: ['link_checkout'],
    exemplo: { nome: 'Mariana Souza', email: 'mariana@exemplo.com', link_checkout: 'https://pay.cakto.com.br/exemplo' },
  },
  pix_gerado: {
    nome: 'Pix gerado',
    quando: 'Quando alguém gera um Pix no checkout e ainda não pagou.',
    produto: 'acervo',
    variaveis: [...VARIAVEIS_COMUNS, { id: 'link_checkout', texto: 'Link pra voltar ao checkout' }, { id: 'pix_codigo', texto: 'Código Pix copia e cola' }, { id: 'pix_vence', texto: 'Validade do Pix (dia e hora)' }],
    obrigatorias: ['link_checkout'],
    exemplo: { nome: 'Mariana Souza', email: 'mariana@exemplo.com', link_checkout: 'https://pay.cakto.com.br/exemplo', pix_codigo: '00020126580014br.gov.bcb.pix0136a1b2c3d4-e5f6-7890-abcd-ef1234567890520400005303986540587.005802BR5913METODO AVVA6009SAO PAULO62070503***6304ABCD', pix_vence: '12/12 às 14:30' },
  },
  recusado: {
    nome: 'Cartão recusado',
    quando: 'Quando o cartão não aprova no checkout.',
    produto: 'acervo',
    variaveis: [...VARIAVEIS_COMUNS, { id: 'link_checkout', texto: 'Link pra voltar ao checkout' }],
    obrigatorias: ['link_checkout'],
    exemplo: { nome: 'Mariana Souza', email: 'mariana@exemplo.com', link_checkout: 'https://pay.cakto.com.br/exemplo' },
  },
  aplicacao_nova: {
    nome: 'Aplicação nova na Mentoria',
    quando: 'Quando alguém preenche o formulário da Mentoria. Vai pra equipe, não pra candidata.',
    produto: 'mentoria',
    variaveis: [
      { id: 'nome', texto: 'Nome da candidata' },
      { id: 'origem', texto: 'Por qual formulário veio (Ingrid ou Flora)' },
      { id: 'email', texto: 'E-mail da candidata' },
      { id: 'whatsapp', texto: 'WhatsApp da candidata' },
      { id: 'instagram', texto: 'Instagram da candidata' },
      { id: 'nicho', texto: 'Nicho' },
      { id: 'tempo_atuacao', texto: 'Tempo de atuação' },
      { id: 'faturamento', texto: 'Faturamento atual' },
      { id: 'objetivo', texto: 'Objetivo em 6 meses' },
      { id: 'preco_produto', texto: 'Preço do produto principal' },
      { id: 'momento', texto: 'Momento atual' },
      { id: 'o_que_trava', texto: 'O que está travando o crescimento' },
      { id: 'tabela', texto: 'A tabela pronta com todas as respostas' },
      { id: 'link_dashboard', texto: 'Link da aplicação no Hub' },
    ],
    brutas: ['tabela'],
    obrigatorias: [],
    destinatarios: true,
    exemplo: exemploAplicacao(),
  },
  avulso: {
    nome: 'Sem gatilho (avulso)',
    quando: 'Não sai sozinho. Fica guardado pra envio manual a uma lista, que entra na próxima etapa.',
    produto: '',
    variaveis: [...VARIAVEIS_COMUNS, { id: 'link_login', texto: 'Link de entrada (metodoavva.com/login)' }],
    obrigatorias: [],
    exemplo: { nome: 'Mariana Souza', email: 'mariana@exemplo.com' },
  },
}

export const LAYOUTS = [
  { id: 'carta', nome: 'Carta', texto: 'Fundo branco, logo pequena, rodapé com contatos. É o que o Gmail mais deixa na caixa principal.' },
  { id: 'cabecalho', nome: 'Com cabeçalho', texto: 'Faixa marrom com a logo no topo, dentro de um cartão.' },
  { id: 'equipe', nome: 'Aviso interno', texto: 'Faixa verde escura, pros e-mails da equipe.' },
  { id: 'nenhum', nome: 'Só o conteúdo', texto: 'Sem moldura. No modo HTML, o seu código é o e-mail inteiro.' },
]

const REMETENTE_ACERVO = { remetente_nome: 'Acervo de Anúncios', remetente_email: 'suporte@metodoavva.com', responder_para: 'suporte@metodoavva.com' }

// Os cinco e-mails de hoje, no formato de edição. O id é fixo: é por ele que o envio sabe
// qual função do código usar enquanto o e-mail estiver no padrão.
export const PADROES = {
  boas_vindas: {
    id: 'boas_vindas', produto: 'acervo', fase: 'boas_vindas', gatilho: 'compra_aprovada', layout: 'carta', modo: 'texto',
    nome: 'Boas-vindas ao Acervo',
    assunto: 'Seu acervo está liberado (e leva 1 minuto pra entrar)',
    ...REMETENTE_ACERVO,
    corpo: `# {{oi}} Seu acervo está liberado.

A partir de agora, toda vez que você travar na hora de criar um anúncio, tem um lugar pra ver o que está funcionando e **entender por que funciona**. Daí é fazer o seu, do seu jeito.

Pra entrar leva um minuto:

1. Abra [metodoavva.com/login]({{link_login}}) (pode ser pelo celular).
2. Digite o e-mail da compra: **{{email}}**. Não tem senha.
3. Escolha uma coleção pelo que você precisa hoje e abra um anúncio.

[botão: Entrar no acervo | {{link_login}}]

[se kit]
Seu **Kit de Execução** também está liberado. Fica no menu, em "Kit".
[/se kit]

Todo mês entra uma coleção nova em **Melhores do mês**. Vale voltar.

Se o e-mail não entrar de primeira, espere uns 2 minutos e tente de novo: o cadastro pode estar terminando de processar. Se ainda assim não der, [chama a gente no WhatsApp]({{link_whatsapp}}) ou responda este e-mail, que a gente libera na hora.

Te vemos lá dentro,
**Equipe Acervo de Anúncios · Método AVVA**`,
  },
  abandono: {
    id: 'abandono', produto: 'acervo', fase: 'leads', gatilho: 'abandono', layout: 'cabecalho', modo: 'texto',
    nome: 'Carrinho abandonado',
    assunto: 'Ficou alguma dúvida? Seu acervo ainda está te esperando',
    ...REMETENTE_ACERVO,
    corpo: `# {{oi}} Ficou alguma dúvida?

A gente viu que você chegou até a página de pagamento do **Acervo de Anúncios** e acabou não finalizando. Acontece, a vida corre.

Só pra lembrar o que te espera lá dentro: uma curadoria de anúncios que funcionam, organizados por objetivo, **com a análise do porquê cada um vende**. Você entende a lógica e faz o seu, do seu jeito, pro seu público.

São **R$ 67** por 1 ano de acesso, com **7 dias de garantia**. Se não fizer sentido pra você, a gente devolve.

[botão: Finalizar minha compra | {{link_checkout}}]

Se você travou em alguma coisa na hora de pagar, ou quer tirar uma dúvida antes de decidir, pode responder este e-mail ou **chamar a gente no WhatsApp pelo botão abaixo**.

[whatsapp]

Um abraço,
**Equipe Acervo de Anúncios · Método AVVA**`,
  },
  pix: {
    id: 'pix', produto: 'acervo', fase: 'leads', gatilho: 'pix_gerado', layout: 'cabecalho', modo: 'texto',
    nome: 'Pix gerado',
    assunto: 'Seu Pix foi gerado: falta só o pagamento pra liberar o acervo',
    ...REMETENTE_ACERVO,
    corpo: `# {{oi}} Seu Pix está pronto.

Você gerou o Pix do **Acervo de Anúncios** e falta só uma coisa: pagar. Assim que o pagamento cair, **seu acesso é liberado na hora** e você recebe outro e-mail com o passo a passo pra entrar.

[pix]

[botão: Abrir a página de pagamento | {{link_checkout}}]

Se o Pix expirou ou alguma coisa deu errado, pode responder este e-mail ou **chamar a gente no WhatsApp pelo botão abaixo**.

[whatsapp]

Te esperamos lá dentro,
**Equipe Acervo de Anúncios · Método AVVA**`,
  },
  recusado: {
    id: 'recusado', produto: 'acervo', fase: 'leads', gatilho: 'recusado', layout: 'cabecalho', modo: 'texto',
    nome: 'Cartão recusado',
    assunto: 'Seu pagamento não foi aprovado (e tem um jeito rápido de resolver)',
    ...REMETENTE_ACERVO,
    corpo: `# {{oi}} Deu um probleminha no pagamento.

O cartão não aprovou o pagamento do **Acervo de Anúncios**. Isso acontece mais do que parece e, na maioria das vezes, nem é culpa sua: pode ser limite, um bloqueio de segurança do banco ou um número digitado errado.

O jeito mais rápido de resolver é **pagar por Pix**. É aprovado na hora e o acesso é liberado em seguida.

## É assim:

1. **Abra o link abaixo** É a mesma página de pagamento, com seus dados já preenchidos.
2. **Escolha Pix** Copie o código e pague pelo app do seu banco.
3. **Pronto** Em um minutinho você recebe o e-mail com o acesso.

[botão: Pagar com Pix | {{link_checkout}}]

Se preferir tentar com o cartão de novo, vale conferir os dados ou usar outro cartão.

E se nada der certo, pode responder este e-mail ou **chamar a gente no WhatsApp pelo botão abaixo**, que a gente resolve junto.

[whatsapp]

Um abraço,
**Equipe Acervo de Anúncios · Método AVVA**`,
  },
  aplicacao_nova: {
    id: 'aplicacao_nova', produto: 'mentoria', fase: 'equipe', gatilho: 'aplicacao_nova', layout: 'equipe', modo: 'texto',
    nome: 'Aviso de aplicação nova',
    assunto: 'Nova aplicação: {{nome}} · {{faturamento}}',
    remetente_nome: 'Mentoria Avva', remetente_email: 'onboarding@resend.dev', responder_para: '',
    destinatarios: 'ingridandrade@arthea.com.br, floraschueler@gmail.com',
    corpo: `[faixa: Mentoria Avva · via {{origem}} | Nova aplicação de {{nome}}]

{{tabela}}

[destaque: O que está travando o crescimento | {{o_que_trava}}]

[botão: Abrir no dashboard → | {{link_dashboard}}]

Responder este e-mail responde direto para a candidata.`,
  },
}

export const IDS_PADRAO = Object.keys(PADROES)

export const GATILHOS_DO_PRODUTO = (produto) => Object.entries(GATILHOS).filter(([, g]) => !g.produto || g.produto === produto).map(([id, g]) => ({ id, ...g }))

// Um e-mail no padrão guarda só a marcação no banco; os textos vêm daqui. Assim o que a
// tela mostra e o que "Restaurar padrão" devolve têm uma fonte só.
export function comPadrao(linha) {
  if (!linha) return linha
  const p = PADROES[linha.id]
  if (!p || !linha.usa_padrao) return linha
  return { ...linha, ...p, ativo: linha.ativo, usa_padrao: true, padrao: true, historico: linha.historico || [], updated_at: linha.updated_at, atualizado_por: linha.atualizado_por }
}

// Variáveis obrigatórias que faltam no corpo (ou em branco no assunto). Devolve os ids.
export function faltando(email) {
  const g = GATILHOS[email?.gatilho]
  if (!g) return []
  const texto = `${email.corpo || ''}`
  return g.obrigatorias.filter(v => !texto.includes(`{{${v}}}`))
}

export const EMAIL_VALIDO = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || '').trim())
