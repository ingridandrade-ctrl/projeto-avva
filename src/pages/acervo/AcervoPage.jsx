import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, Navigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { rastrear, pixelEvento, carregarPixel, carregarClarity, linkCheckout } from '../../lib/acervoTrack'
import { COLLECTIONS, NICHE_LABELS, itemTypeLabel } from '../../lib/catalog'
import { TIPOS, TONS, DESTINOS } from '../../lib/adaptar'
import DriveEmbed from '../../components/ads/DriveEmbed'
import AdaptPanel from '../../components/ads/AdaptPanel'
import Tag from '../../components/ui/Tag'
import CopyButton from '../../components/ui/CopyButton'
import '../../components/ads/AdModal.css'
import './AcervoPage.css'

// ══════════════════════════════════════════════════════════════
// Página de vendas do Acervo de Anúncios (low ticket, tráfego frio
// do Instagram). Tudo que muda com a oferta fica aqui em cima.
// ══════════════════════════════════════════════════════════════
// Oferta da página atual: preço e checkout mudam por rota (ex.: a versão da Flora)
const OfertaContext = createContext(null)

const OFERTA = {
  checkoutUrl: 'https://pay.cakto.com.br/kcpowk4_1253735',
  precoDe: 'R$ 127',   // valor cheio, aparece riscado acima do preço ('' esconde)
  preco: 'R$ 87',
  precoNota: 'Preço de lançamento', // etiqueta ao lado do preço ('' esconde)
  parcelas: '',        // AJUSTAR: parcelamento do checkout, ex.: 'ou 9x de R$ 11,38' ('' esconde)
  reforco: 'Dá menos de R$ 0,25 por dia. Um anúncio que não vende custa beeeem mais que isso.', // 87 / 365 = R$ 0,24
  garantiaDias: 7,
  acessoPor: '1 ano',
  totalColecoes: 6,
  // Julia sugeriu R$ 97 (confirmar com a Flora antes de publicar): troque preco e precoDe
  // Vídeo do acervo por dentro (gravação de tela do celular). Vazio = mostra o mockup no lugar.
  videoUrl: '',                 // AJUSTAR: link do YouTube/Vimeo ou arquivo .mp4 em public/acervo/
  videoPoster: '/acervo/tela-acervo.webp',
}

// Prints do passo a passo (AJUSTAR: trocar pelos prints reais da área de membros no celular)
const PASSOS_PRINTS = [
  { n: '1', titulo: 'Você entra e escolhe o objetivo', texto: 'Atrair seguidores, captar leads, provar que funciona, vender agora. Cada coleção é um momento da venda. Você escolhe pelo objetivo do anúncio que quer fazer.', src: '/acervo/passo-1.webp', alt: 'As seis coleções por objetivo na área de membros' },
  { n: '2', titulo: 'Você filtra pelo seu tipo de negócio', texto: 'Dentro da coleção, você marca o seu tipo de negócio e vê só os anúncios voltados pro que você vende.', src: '/acervo/passo-2.webp', alt: 'Coleção aberta na área de membros, com o filtro por tipo de negócio' },
  { n: '3', titulo: 'Você abre o anúncio, lê a análise e faz a sua versão', texto: 'A análise explica por que ele vende. Do lado, o botão Fazer a minha versão: você preenche a sua ficha e abre direto na sua IA.', src: '/acervo/passo-3.webp', alt: 'Anúncio aberto na área de membros, com a análise do lado' },
]


// Quem faz o acervo: fotos da colagem (AJUSTAR: colocar 5 fotos em public/acervo/quem/, 1.jpg a 5.jpg)
const QUEM_FOTOS = [
  { src: '/acervo/quem/1.jpg', alt: 'Flora e Ingrid num mirante' },
  { src: '/acervo/quem/2.jpg', alt: 'Flora e Ingrid no Rio' },
  { src: '/acervo/quem/3.jpg', alt: 'Flora e Ingrid se abraçando' },
  { src: '/acervo/quem/4.jpg', alt: 'Flora e Ingrid trabalhando' },
]

// Depoimentos de quem já comprou (AJUSTAR: colar os reais; nome e nicho). Vazio = seção não aparece.
const DEPOIMENTOS = [
  // { nome: 'Nome', nicho: 'Clínica de estética', texto: '...' },
]


const PRA_QUEM = [
  <><strong>Tem um negócio local, presta serviço, vende infoproduto ou tem e-commerce</strong> e roda (ou quer rodar) os próprios anúncios</>,
  <><strong>Acabou de colocar um produto no mundo</strong> e está sem ideia de anúncio</>,
  <><strong>Cansou de garimpar referência sozinha</strong> e quer entender por que cada uma funciona</>,
  <><strong>Prefere ver o que já funciona</strong> antes de inventar o seu</>,
  <><strong>Já gastou com anúncio que não vendeu</strong> e quer saber o que faltou no criativo</>,
  <><strong>Quer criar o anúncio em minutos</strong>, com uma ferramenta que escreve a sua versão na sua voz</>,
]

// Coleções mostradas nos cards (as 6 por objetivo + a curadoria mensal)
// Capas reais das coleções, as mesmas da área de membros (cadastradas no admin)
const CAPAS_COLECOES = {
  'ser-descoberta': 'https://ufprndosuvqbrqlvndry.supabase.co/storage/v1/object/public/covers/ser-descoberta-1793649588587.webp',
  'captar-leads': 'https://ufprndosuvqbrqlvndry.supabase.co/storage/v1/object/public/covers/captar-leads-1793653459281.webp',
  'mostrar-que-voce-entende': 'https://ufprndosuvqbrqlvndry.supabase.co/storage/v1/object/public/covers/mostrar-que-voce-entende-1793654306990.webp',
  'provar-que-funciona': 'https://ufprndosuvqbrqlvndry.supabase.co/storage/v1/object/public/covers/provar-que-funciona-1793650114882.webp',
  'quebrar-o-mas': 'https://ufprndosuvqbrqlvndry.supabase.co/storage/v1/object/public/covers/quebrar-o-mas-1793654125233.webp',
  'vender-agora': 'https://ufprndosuvqbrqlvndry.supabase.co/storage/v1/object/public/covers/vender-agora-1793653833845.webp',
}

const COLECOES = [
  ...COLLECTIONS.filter(c => !c.retired && !c.isBonus).sort((a, b) => a.order - b.order).map(c => ({
    slug: c.slug,
    titulo: c.title,
    subtitulo: c.subtitle,
    kicker: c.isBonus ? 'Bônus' : `Coleção ${String(c.order).padStart(2, '0')}`,
    gradient: c.gradient,
    capa: CAPAS_COLECOES[c.slug] || '',
  })),
  {
    slug: 'melhores-do-mes',
    titulo: 'Melhores do mês',
    subtitulo: 'Curadoria nova todo mês',
    kicker: 'Todo mês',
    gradient: 'linear-gradient(135deg, #3F7A66 0%, #8A5C3F 55%, #D4B99A 100%)',
    capa: 'https://ufprndosuvqbrqlvndry.supabase.co/storage/v1/object/public/covers/melhores-de-novembro-2026-1793916891065.webp',
  },
]

// Bônus: entram junto com o acervo, sem custo
const BONUS = [
  { titulo: 'Especial Mini VSL', texto: 'Anúncios mais longos, de 1 a 3 minutos, que vendem sozinhos. Pra quem quer entender como se segura atenção até a oferta.', capa: '/acervo/capa-minivsl.webp' },
  { titulo: 'Especial Páginas', texto: 'Páginas de vendas, captura, obrigado e serviço, com a análise do que faz cada uma converter. E a nossa ferramenta monta a sua, bloco por bloco.', capa: '/acervo/capa-paginas.webp' },
]

// A ferramenta, passo a passo, do jeito que acontece lá dentro
const FERRAMENTA_PASSOS = [
  { n: '1', titulo: 'Você preenche a sua ficha uma vez.', texto: 'O que você vende, pra quem e uma prova real. Fica salvo no seu celular.' },
  { n: '2', titulo: 'Você escolhe como escreve.', texto: 'Direta, leve, acolhedora, elegante. Se colar um texto seu, ela imita o seu jeito.' },
  { n: '3', titulo: 'Você diz pra onde o anúncio leva.', texto: 'WhatsApp, site, página de vendas ou direct.' },
  { n: '4', titulo: 'Você abre no ChatGPT ou no Claude.', texto: 'Um toque e a sua versão aparece: a mesma estrutura do original, na sua voz, com a sua prova.' },
]

// O que a ferramenta garante (vem das regras que o prompt carrega)
const FERRAMENTA_REGRAS = [
  { titulo: 'Não copia o original', texto: 'Repete a estrutura, nunca as frases.' },
  { titulo: 'Não inventa número', texto: 'Prova e preço só entram se você deu.' },
  { titulo: 'Pergunta antes de chutar', texto: 'Se faltar algo, ela pergunta primeiro.' },
  { titulo: 'Sem cara de IA', texto: 'Sem frase de efeito, jargão ou emoji.' },
  { titulo: 'Funciona na versão gratuita', texto: 'ChatGPT ou Claude, sem plano pago.' },
  { titulo: 'Vídeo, imagem, carrossel e página', texto: 'Cada formato com a sua entrega.' },
]

// O que a IA entrega em cada formato, no "Fazer a minha versão"
const IA_SAIDAS = [
  { formato: 'Vídeo', itens: ['A fala completa, na sua voz, com a mesma duração do original', 'As cenas, uma a uma', '2 ganchos extras pra testar', 'A legenda do post'] },
  { formato: 'Imagem', itens: ['A frase da imagem', 'A descrição do visual pra você montar', 'A legenda do post'] },
  { formato: 'Carrossel', itens: ['De 4 a 7 telas, com o texto de cada uma', '2 opções de capa'] },
  { formato: 'Página', itens: ['Os blocos da página, na ordem', 'O texto de cada botão', '2 títulos de primeira dobra'] },
]

// Análises reais do acervo, do jeito que estão lá dentro
// Mesmo formato dos anúncios do acervo: o pop-up da espiadinha é o modal da área de membros
const ESPIADINHA = [
  {
    id: 'espiada-1',
    marca: '01',
    title: 'Especialista em posicionamento: mitos do Instagram para aula gravada',
    tipo: 'Vídeo · Infoproduto',
    colecao: 'Melhores de Setembro 2026',
    media_type: 'video',
    niches: ['infoproduto'],
    objectives: ['vender'],
    drive_url: 'https://drive.google.com/file/d/18USYqZIvfmPj5PC11trkP1sG-EqRc_yL/view',
    analysis: `A especialista em comunicação e posicionamento derruba uma por uma as saídas que todo mundo tenta para crescer no Instagram, postar todo dia, fazer carrossel, impulsionar e contratar social media, com o nome de cada uma escrito grande na tela, antes de convidar para uma aula gravada.

Cada uma cai com uma imagem fácil de lembrar. Postar todo dia sem um formato que funcione é repetir o mesmo erro 30 vezes no mês, e impulsionar conteúdo que não foi validado é jogar gasolina numa casa que já está pegando fogo. Para quem já tentou tudo isso e não cresceu, o que fica aos poucos é a sensação de que o problema nunca foi falta de esforço, e isso deixa a pessoa aberta para o que vem depois.

O que vem é um nome, cotas de alcance, uma entrega extra que, segundo ela, o Instagram reserva para perfis pequenos e que ninguém conta que existe. Esse nome soa como uma regra escondida, então explica por que o perfil travou e ainda desperta curiosidade. A aula promete mostrar um vídeo indo de zero a 500 mil views, montado com uma amiga, e como adaptar o formato mesmo para nicho pequeno. Para dar peso, ela conta que empresas pagam caro pelas palestras fechadas dela, e pede em troca só que a pessoa aplique e mande o print.

Pra aplicar: liste as soluções que a sua cliente já tentou e explique com uma imagem simples por que cada uma não funciona. Tire a culpa dela, dê um nome ao caminho que você ensina e convide para a aula ou para onde você for enviar ela.`,
  },
  {
    id: 'espiada-2',
    marca: '02',
    title: 'Letícia Vaz Store: desafio de 100 calças para vender a calça jeans',
    tipo: 'Vídeo · E-commerce',
    colecao: 'Melhores de Julho 2026',
    media_type: 'video',
    niches: ['ecommerce'],
    objectives: ['vender'],
    drive_url: 'https://drive.google.com/file/d/1BSsRMSv2EyuAF_2vtr7vArw_2-8vtY_Z/view',
    analysis: `Nesse vídeo, a Letícia Vaz transforma a venda de uma calça jeans num desafio: ela diz que precisa vender 100 calças naquele dia e, enquanto vende, mostra cinco formas diferentes de divulgar a peça.

O desafio prende porque cria uma história com final aberto, e quem assiste quer saber se ela vai conseguir. As cinco formas fazem o vídeo servir para dois públicos ao mesmo tempo: a cliente que quer a calça e quem também vende e quer aprender a divulgar.

O mais interessante é que cada forma de divulgar também funciona como argumento de venda. Quando ela usa a calça numa reunião, num show e em casa, a cliente imagina a peça na própria rotina. Quando responde quem tem cintura fina e quadril largo, quem é muito alta e quem é baixinha, mostrando que a barra dá para cortar na tesoura, ela tira a dúvida de cada tipo de corpo. O bastidor mostra quantas vezes a calça foi pedida e os detalhes de acabamento, e os prints de clientes elogiando deixam outras mulheres convencerem por ela.

O próprio desafio é a quinta forma e amarra as outras, porque quem acompanhou acaba torcendo pela meta. No fim, ela mostra mais uma calça e pede para comentar calça para receber o link, um pedido pequeno que coloca a pessoa dentro do desafio.

Pra aplicar: crie uma meta pública de vendas e conte para a sua cliente, para ela acompanhar e torcer. Mostre o produto na rotina, responda as dúvidas de cada tipo de cliente, mostre o bastidor e deixe as clientes falarem por você. Feche com um pedido simples, ligado à meta que você anunciou.`,
  },
  {
    id: 'espiada-3',
    marca: '03',
    title: 'Engenheira: anúncio desenhado à mão para atrair seguidores',
    tipo: 'Imagem estática · Serviço',
    colecao: 'Melhores de Novembro 2026',
    media_type: 'image',
    niches: ['servico'],
    objectives: ['ser-descoberta'],
    drive_url: 'https://drive.google.com/file/d/10Z846iz5PoPMkWUpy1iBQs5x4lPUjIy-/view',
    analysis: `No meio de tanto anúncio feito com IA, ela aparece com um desenho feito à mão numa folha de papel. E ainda faz uma sátira: tô cansada de anúncios feitos com IA, aqui tá o meu. É engraçado e prende a atenção porque fala de algo que todo mundo que tá no Instagram reconhece, um monte de anúncio feito com IA. Então prende a atenção até de quem não está procurando o serviço dela.

O desenho simples também mostra que tem uma pessoa de verdade ali, com humor e sem pose, e isso aproxima num serviço técnico como engenharia. E explica o que ela faz sem complicar: o terreno vazio e depois a casa pronta. Qualquer pessoa entende, sem termo técnico e sem texto longo.

No fim, pode me chamar, do jeito que a gente fala com uma conhecida. Não tem preço nem oferta, porque a ideia é ela ser vista e lembrada, e não vender naquele momento.

Pra aplicar: pense no que todo mundo do seu mercado está fazendo igual e faça de um jeito que a própria peça brinque com isso. Use a simplicidade a seu favor: mostre o que você faz num antes e depois que qualquer pessoa entenda, deixe a sua personalidade aparecer e termine com um convite informal, como você falaria pessoalmente.`,
  },
]

// Checklist do que está incluído, dentro da oferta
const INCLUSO = [
  <><strong>Acervo vivo</strong>: anúncios novos garimpados e analisados pela gente</>,
  <><strong>Análise em cada anúncio</strong>: por que funciona e o que importa nele</>,
  <><strong>Fazer a minha versão</strong>, a nossa ferramenta, ao lado de todo anúncio e página</>,
  <><strong>{OFERTA.totalColecoes} coleções por objetivo</strong>, do topo ao fundo do funil, com filtro por tipo de negócio</>,
  <><strong>Melhores do mês</strong> e os dois especiais: Mini VSL e Páginas</>,
  <><strong>Área de membros no celular</strong>, com favoritos, busca e marcação do que você já viu</>,
  <><strong>{OFERTA.acessoPor} de acesso</strong>, com tudo que entrar nesse período</>,
]


const CENARIOS = [
  {
    letra: 'A',
    titulo: 'Sem o acervo',
    itens: [
      'Você abre o gerenciador e trava na hora de escrever o anúncio',
      'Você posta, impulsiona e torce. A verba vai embora e a venda não vem',
      'Mais um mês olhando o anúncio dos outros, sem saber por que o seu não vende',
    ],
  },
  {
    letra: 'B',
    titulo: 'Com o acervo',
    itens: [
      'Você abre o celular, escolhe a coleção pelo objetivo e encontra um anúncio que já funcionou pra um negócio como o seu',
      'Você lê a análise, entende por que ele vende e a ferramenta escreve a sua versão. Em poucos minutos o anúncio está pronto pra gravar',
      'Você tem anúncios rodando com estrutura e a ficha pronta pra fazer o próximo. E olha pra qualquer anúncio sabendo por que ele vende',
    ],
  },
]

const FAQ = [
  {
    q: 'Mas o meu nicho é diferente, isso não vai funcionar pra mim…',
    a: 'O acervo é organizado pelo objetivo do anúncio (atrair seguidores, captar leads, mostrar que você entende, provar que funciona, quebrar o "mas...", vender agora), e dentro de cada coleção você filtra pelo seu tipo de negócio. A estrutura que faz uma loja de roupa vender é a mesma que faz uma nutricionista fechar agenda.',
  },
  {
    q: 'De onde vêm os anúncios?',
    a: 'A gente garimpa o mercado: anúncios que estão rodando e vendendo, de negócios de todo tipo. Cada um entra no acervo com a análise de por que funciona.',
  },
  {
    q: 'Tenho serviço e infoproduto. Filtro por qual?',
    a: 'Você filtra um de cada vez, e vale olhar os dois: muitos anúncios estão marcados nos dois tipos, porque a estrutura que fecha agenda é parecida com a que vende um curso.',
  },
  {
    q: 'Mas eu já comprei curso de anúncio e não saí do lugar…',
    a: 'Aqui você não precisa estudar antes de fazer. A referência vem pronta, com a análise do lado, e a ferramenta escreve a sua versão. Dá pra publicar o primeiro anúncio ainda hoje.',
  },
  {
    q: 'Mas eu nem sei se vou ter tempo de usar…',
    a: 'Cada análise tem poucas linhas. Dez minutos no celular bastam pra escolher um anúncio e sair com a sua versão pronta pra gravar.',
  },
  {
    q: 'A ferramenta vai fazer o anúncio por mim?',
    a: 'Ela escreve a sua versão, mas a partir do que você entendeu. Primeiro você lê a análise e vê por que aquele anúncio funciona. Depois preenche a sua ficha (o que vende, pra quem, uma prova real, como a sua cliente fala) e a ferramenta escreve na sua voz, com a sua prova, sem inventar número. O objetivo é você ganhar autonomia, e a ferramenta encurtar o caminho.',
  },
  {
    q: 'Nunca rodei um anúncio, tenho pouca verba ou só impulsiono. É pra mim?',
    a: 'É. O acervo mostra o que colocar dentro do anúncio, e criativo com estrutura rende mais com verba pequena ou grande. Impulsionar também é anúncio: você escolhe a estrutura, adapta e impulsiona. Configurar a campanha é outra etapa, e o acervo não cobre essa parte.',
  },
  {
    q: `Depois de ${OFERTA.acessoPor} de acesso, o que acontece?`,
    a: 'Durante esse período você tem tudo: as coleções, os anúncios novos que forem entrando, as análises e a ferramenta. Perto do fim, a gente te avisa e você decide se quer renovar.',
  },
  {
    q: 'Tenho reembolso?',
    a: `Tem. São ${OFERTA.garantiaDias} dias de garantia. Se você entrar e não fizer sentido pra você, é só pedir e você recebe 100% de volta.`,
  },
]


// Os botões levam pra seção do preço; só o botão de dentro do preço vai pro checkout
function Cta({ children, variante = 'terracotta', largo = false, checkout = false }) {
  function irParaOferta(e) {
    const alvo = document.getElementById('oferta')
    if (!alvo) return
    e.preventDefault()
    alvo.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const { checkoutUrl, variante: versao, preco } = useContext(OfertaContext)
  const texto = typeof children === 'string' ? children : ''
  function clicou(e) {
    if (checkout) {
      const valor = Number(String(preco || '').replace(/[^\d,]/g, '').replace(',', '.')) || undefined
      rastrear('checkout_click', { botao: texto, valor }, { variante: versao, agora: true })
      return
    }
    rastrear('cta_click', { botao: texto }, { variante: versao })
    irParaOferta(e)
  }
  return (
    <a className={`lp-cta lp-cta--${variante} ${largo ? 'lp-cta--largo' : ''}`} href={checkout ? checkoutUrl : '#oferta'} rel={checkout ? 'noopener' : undefined} onClick={clicou}>
      <i aria-hidden="true">✦</i>
      <span>{children}</span>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></svg>
    </a>
  )
}

// Aparece com um leve deslize quando entra na tela
function Reveal({ as: Tag = 'div', className = '', delay = 0, children, ...rest }) {
  const ref = useRef(null)
  const [vis, setVis] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window)) { setVis(true); return }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVis(true); io.disconnect() } }, { rootMargin: '0px 0px -8% 0px', threshold: 0.1 })
    io.observe(el)
    // Garantia: se o observador não disparar (alguns webviews), aparece mesmo assim
    const t = setTimeout(() => setVis(true), 1800)
    return () => { io.disconnect(); clearTimeout(t) }
  }, [])
  return <Tag ref={ref} className={`lp-reveal ${vis ? 'is-in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }} {...rest}>{children}</Tag>
}

// Miniatura do "Fazer a minha versão": os mesmos passos e opções do painel
// real, pra pessoa ver o que vai encontrar lá dentro
// Filtro por tipo de negócio: botões soltos, clicáveis, sem seleção inicial
const TIPOS_FILTRO = ['Infoproduto', 'E-commerce', 'Negócio local', 'Serviço']
function FiltroTipos() {
  const [tipo, setTipo] = useState('')
  return (
    <div className="lp-tipos" role="group" aria-label="Filtrar por tipo de negócio">
      <span className="lp-tipos__rotulo">Filtrar por tipo de negócio</span>
      <div className="lp-tipos__botoes">
        {TIPOS_FILTRO.map(t => (
          <button type="button" key={t} className={t === tipo ? 'is-on' : ''} aria-pressed={t === tipo} onClick={() => setTipo(t === tipo ? '' : t)}>{t}</button>
        ))}
      </div>
    </div>
  )
}

// Linhas curtas dos cards das coleções (na seção "O que você vai encontrar")
const LINHAS_COLECOES = {
  'ser-descoberta': 'Pra quem ainda não te conhece',
  'captar-leads': 'Cadastros pro seu evento, lançamento ou lista',
  'mostrar-que-voce-entende': 'Autoridade e confiança',
  'provar-que-funciona': 'Prova social e resultado real',
  'quebrar-o-mas': 'As objeções e os motivos pra adiar',
  'vender-agora': 'Oferta direta e remarketing',
}

function PainelIA() {
  const [tipo, setTipo] = useState('Negócio local')
  const [tom, setTom] = useState('Direta')
  const [destino, setDestino] = useState('WhatsApp')
  const [formato, setFormato] = useState(0)
  const regra = TONS.find(t => t.nome === tom)?.regra

  return (
    <div className="lp-painel" aria-label="Como funciona o Fazer a minha versão">
      <div className="lp-painel__topo">
        <span className="lp-painel__ia">✦ Fazer a minha versão <small>com IA</small></span>
      </div>

      <div className="lp-painel__passo">
        <span className="lp-painel__num">1</span>
        <div>
          <strong>Seu negócio</strong>
          <div className="lp-painel__chips">
            {TIPOS.map(t => <button type="button" key={t} className={tipo === t ? 'is-on' : ''} onClick={() => setTipo(t)}>{t}</button>)}
          </div>
          <div className="lp-painel__campos">
            <span>O que você vende</span>
            <span>Pra quem, com detalhe</span>
            <span>O que muda pra ela</span>
            <span>Uma prova real, com contexto</span>
          </div>
        </div>
      </div>

      <div className="lp-painel__passo">
        <span className="lp-painel__num">2</span>
        <div>
          <strong>A sua voz</strong>
          <div className="lp-painel__campos">
            <span>Como a sua cliente fala do problema</span>
            <span>Um texto seu, do jeito que você fala</span>
          </div>
          <em className="lp-painel__rotulo">Como você escreve</em>
          <div className="lp-painel__chips">
            {TONS.map(t => <button type="button" key={t.nome} className={tom === t.nome ? 'is-on' : ''} onClick={() => setTom(t.nome)}>{t.nome}</button>)}
          </div>
          {regra && <p className="lp-painel__regra">{regra}</p>}
        </div>
      </div>

      <div className="lp-painel__passo">
        <span className="lp-painel__num">3</span>
        <div>
          <strong>Pra onde o anúncio leva</strong>
          <div className="lp-painel__chips">
            {DESTINOS.map(d => <button type="button" key={d} className={destino === d ? 'is-on' : ''} onClick={() => setDestino(d)}>{d}</button>)}
          </div>
        </div>
      </div>

      <div className="lp-painel__passo lp-painel__passo--final">
        <span className="lp-painel__num">4</span>
        <div>
          <strong>Agora é só abrir na IA</strong>
          <div className="lp-painel__ias">
            <span className="lp-painel__btn">Abrir no ChatGPT</span>
            <span className="lp-painel__btn lp-painel__btn--claude">Abrir no Claude</span>
          </div>
          <em className="lp-painel__rotulo">O que sai, por formato</em>
          <div className="lp-painel__formatos" role="tablist" aria-label="Formato">
            {IA_SAIDAS.map((f, i) => <button type="button" role="tab" aria-selected={formato === i} key={f.formato} className={formato === i ? 'is-on' : ''} onClick={() => setFormato(i)}>{f.formato}</button>)}
          </div>
          <ul className="lp-painel__saida">
            {IA_SAIDAS[formato].itens.map(it => <li key={it}>{it}</li>)}
          </ul>
        </div>
      </div>
    </div>
  )
}

// Card que inclina de leve seguindo o mouse (só em telas com cursor)
function CardColecao({ c, index }) {
  const ref = useRef(null)
  function move(e) {
    const el = ref.current
    if (!el || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const r = el.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5
    const y = (e.clientY - r.top) / r.height - 0.5
    el.style.setProperty('--rx', `${(-y * 8).toFixed(2)}deg`)
    el.style.setProperty('--ry', `${(x * 10).toFixed(2)}deg`)
  }
  function leave() {
    const el = ref.current
    if (!el) return
    el.style.setProperty('--rx', '0deg')
    el.style.setProperty('--ry', '0deg')
  }
  return (
    <Reveal as="li" className={`lp-card ${index % 2 ? 'lp-card--teal' : 'lp-card--terra'}`} delay={index * 60}>
      <div ref={ref} className="lp-card__tilt" onMouseMove={move} onMouseLeave={leave}>
        <h3>{c.titulo}</h3>
        <p>{c.subtitulo}</p>
      </div>
    </Reveal>
  )
}

function CardBonus({ b, index }) {
  const ref = useRef(null)
  function move(e) {
    const el = ref.current
    if (!el || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const r = el.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5
    const y = (e.clientY - r.top) / r.height - 0.5
    el.style.setProperty('--rx', `${(-y * 6).toFixed(2)}deg`)
    el.style.setProperty('--ry', `${(x * 8).toFixed(2)}deg`)
  }
  function leave() {
    const el = ref.current
    if (!el) return
    el.style.setProperty('--rx', '0deg')
    el.style.setProperty('--ry', '0deg')
  }
  return (
    <Reveal as="li" className="lp-bonus__card" delay={index * 80}>
      <div ref={ref} className="lp-bonus__tilt" onMouseMove={move} onMouseLeave={leave}>
        <img className="lp-bonus__capa" src={b.capa} alt="" loading="lazy" width="720" height="957" />
        <span className="lp-bonus__kicker">Bônus {String(index + 1).padStart(2, '0')}</span>
        <h3>{b.titulo}</h3>
        <p>{b.texto}</p>
      </div>
    </Reveal>
  )
}

// Selo redondo com texto girando em volta (adesivo)
function Selo({ id, texto, className = '', justa = false }) {
  return (
    <span className={`lp-selo ${className}`} aria-hidden="true">
      <svg viewBox="0 0 120 120" className="lp-selo__anel">
        <defs><path id={id} d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" /></defs>
        <text><textPath href={`#${id}`} textLength={justa ? 276 : undefined} lengthAdjust={justa ? 'spacing' : undefined}>{texto}</textPath></text>
      </svg>
      <i>✦</i>
    </span>
  )
}

// Letreiro correndo com as coleções
function Letreiro() {
  const itens = [...COLECOES.map(c => c.titulo), 'com análise', 'com a nossa ferramenta']
  const fila = [...itens, ...itens]
  return (
    <div className="lp-letreiro" aria-hidden="true">
      <div className="lp-letreiro__faixa">
        {fila.map((t, i) => <span key={i}>{t}<em>✦</em></span>)}
      </div>
    </div>
  )
}

function Logo({ className = '' }) {
  return (
    <span className={`lp-logo ${className}`}>
      <span className="lp-logo__a">acervo</span>
      <span className="lp-logo__b">de anúncios</span>
    </span>
  )
}

// `oferta` sobrescreve preço, preço cheio, etiqueta, reforço e checkout por rota (ex.: /acervo-de-anuncios-flora)
// Lê, uma vez por visita, o que o admin define pra cada versão (preço, checkout, status)
// e o id do Pixel. Sem banco, a página usa o que está no código.
function useVersaoDoAdmin(variante) {
  const [versao, setVersao] = useState(null)
  const [config, setConfig] = useState({})
  useEffect(() => {
    let vivo = true
    Promise.all([
      supabase.from('acervo_versoes').select('*').eq('id', variante).maybeSingle(),
      supabase.from('acervo_config').select('chave, valor').eq('publico', true),
    ]).then(([v, c]) => {
      if (!vivo) return
      setVersao(v.data || false)
      setConfig(Object.fromEntries((c.data || []).map(x => [x.chave, x.valor])))
    }).catch(() => { if (vivo) setVersao(false) })
    return () => { vivo = false }
  }, [variante])
  // Pixel e Clarity têm um padrão no código pra não esperar o banco: a visita e o PageView
  // saem assim que a página abre. O admin continua mandando quando preenchido.
  return { versao, pixel: config.pixel_id || PIXEL_PADRAO, clarity: config.clarity_id || CLARITY_PADRAO }
}
const PIXEL_PADRAO = '1865916594560287'
const CLARITY_PADRAO = 'zoe6bbqypn'

// `oferta` sobrescreve preço, preço cheio, etiqueta, reforço e checkout por rota.
// `variante` identifica a versão no teste A/B: vai no utm_content do checkout e nos eventos.
export default function AcervoPage({ oferta: ofertaProp, variante = '1' }) {
  const { versao, pixel, clarity } = useVersaoDoAdmin(variante)
  const doAdmin = versao ? {
    preco: versao.preco, precoDe: versao.preco_de, precoNota: versao.preco_nota,
    reforco: versao.reforco, checkoutUrl: versao.checkout_url || undefined,
  } : {}
  const oferta = { ...OFERTA, ...ofertaProp, ...Object.fromEntries(Object.entries(doAdmin).filter(([, v]) => v != null && v !== '')), variante }
  const semFotos = variante === '2'
  oferta.checkoutUrl = linkCheckout(oferta.checkoutUrl, variante)

  useEffect(() => {
    document.documentElement.dataset.acervoVariante = variante
    window.dataLayer = window.dataLayer || []
    window.dataLayer.push({ event: 'acervo_page_view', acervo_variante: variante })
  }, [variante])

  // Visita e Pixel: a visita vai pro coletor assim que a página abre, sem esperar o banco.
  // O coletor diz se é pessoa ou robô da Meta (revisão de anúncio). Só pra pessoa a gente
  // carrega o Pixel e o Clarity, e o PageView do navegador sai com o mesmo id do servidor.
  // Se o coletor não responder em 2,5 s, assume pessoa. Quanto antes o PageView sai, mais
  // cedo a Meta conta a "visita na página" de quem clicou no anúncio.
  const visitaRef = useRef(false)
  useEffect(() => {
    if (visitaRef.current) return
    visitaRef.current = true
    const doHtml = window.__acervoVisita
    if (doHtml && doHtml.verdito) {
      // O HTML já pediu o veredito e, pra pessoa, já carregou o Pixel e mandou o PageView com esse id.
      // Aqui só manda o evento do servidor com o mesmo id e liga o Clarity.
      rastrear('page_view', {}, { variante, agora: true, id: doHtml.id, semPixel: true })
      doHtml.verdito.then(r => { if (!(r && r.ignorado)) { if (pixel && !doHtml.pixel) carregarPixel(pixel); if (clarity) carregarClarity(clarity) } })
      return
    }
    let decidido = false
    const liberar = (resposta) => {
      if (decidido) return
      decidido = true
      if (resposta && resposta.ignorado) return
      if (pixel) carregarPixel(pixel)
      if (clarity) carregarClarity(clarity)
      pixelEvento('page_view', idVisita, {}, variante)
    }
    const idVisita = rastrear('page_view', {}, { variante, agora: true, aoResponder: liberar })
    setTimeout(() => liberar(null), 2500)
  }, [pixel, clarity, variante])

  // Até onde a pessoa chegou: cada seção conta uma vez por visita
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return
    const vistas = new Set()
    const io = new IntersectionObserver((entradas) => {
      for (const en of entradas) {
        if (!en.isIntersecting) continue
        const nome = en.target.dataset.secao
        if (!nome || vistas.has(nome)) continue
        vistas.add(nome)
        rastrear('secao_vista', { secao: nome }, { variante })
      }
    // Conta quando qualquer parte da seção entra na metade de cima da tela: assim seções
    // mais altas que a tela também contam (com threshold por porcentagem elas nunca contavam)
    }, { rootMargin: '0px 0px -50% 0px', threshold: 0 })
    document.querySelectorAll('[data-secao]').forEach(el => io.observe(el))
    return () => io.disconnect()
  }, [variante])

  const [aberta, setAberta] = useState(-1)
  const [analiseAberta, setAnaliseAberta] = useState(null) // índice da análise no pop-up
  const fecharRef = useRef(null)
  const origemRef = useRef(null)

  function abrirAnalise(i, e) {
    rastrear('espiadinha_aberta', { anuncio: ESPIADINHA[i]?.title }, { variante })
    origemRef.current = e?.currentTarget || null
    setAnaliseAberta(i)
  }

  const toque = useRef(null)

  // Pop-up: foco no fechar, Esc fecha, setas trocam de anúncio, body fixo como no modal
  // da área de membros (iOS ignora overflow hidden), foco de volta ao botão que abriu
  function fecharAnalise(depois) {
    setAnaliseAberta(null)
    requestAnimationFrame(() => {
      if (depois) depois()
      else origemRef.current?.focus({ preventScroll: true })
    })
  }

  const popupAberto = analiseAberta !== null
  useEffect(() => {
    if (!popupAberto) return
    const onKey = e => {
      const tag = (e.target?.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea') return
      if (e.key === 'Escape') fecharAnalise()
      if (e.key === 'ArrowLeft') setAnaliseAberta(i => (i + ESPIADINHA.length - 1) % ESPIADINHA.length)
      if (e.key === 'ArrowRight') setAnaliseAberta(i => (i + 1) % ESPIADINHA.length)
    }
    document.addEventListener('keydown', onKey)
    const scrollY = window.scrollY
    const estilo = document.body.style
    const prev = { overflow: estilo.overflow, position: estilo.position, top: estilo.top, width: estilo.width }
    Object.assign(estilo, { overflow: 'hidden', position: 'fixed', top: `-${scrollY}px`, width: '100%' })
    fecharRef.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      Object.assign(estilo, prev)
      window.scrollTo({ top: scrollY, behavior: 'instant' })
    }
  }, [popupAberto])

  function onTouchStart(e) { toque.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }
  function onTouchEnd(e) {
    if (!toque.current) return
    const dx = e.changedTouches[0].clientX - toque.current.x
    const dy = e.changedTouches[0].clientY - toque.current.y
    toque.current = null
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      setAnaliseAberta(i => (i + (dx < 0 ? 1 : ESPIADINHA.length - 1)) % ESPIADINHA.length)
    }
  }

  useEffect(() => {
    document.title = 'Acervo de Anúncios — AVVA Hub'
  }, [])

  if (versao && versao.status !== 'ativa' && variante !== '1') return <Navigate to="/acervo-de-anuncios" replace />

  return (
    <OfertaContext.Provider value={oferta}>
    <div className={`lp lp--${variante}`} data-variante={variante}>
      {/* ── 1. Hero ── */}
      <div className="lp-moldura">
      <div className="lp-moldura__inner">
      <section className="lp-hero" id="topo" data-secao="hero">
        <div className="lp-hero__inner">
          <div className="lp-hero__logo">
            <img className="lp-logomarca" src="/acervo/logo.webp" alt="acervo de anúncios" width="600" height="511" fetchPriority="high" />
          </div>
          <h1 className="lp-hero__frase">
            Acesse a curadoria dos <br className="lp-br-d" />melhores anúncios do digital <br className="lp-br-d" />e crie os seus <em>em poucos&nbsp;cliques.</em>
          </h1>
          <p className="lp-hero__destaque">
            Chega de testar 300 anúncios pra 1 dar certo. No acervo, você acessa <strong>anúncios validados</strong>, com filtro por nicho e objetivo, e a ferramenta que adapta cada um pro seu&nbsp;negócio.
          </p>
          <Cta>Quero o acervo</Cta>
          <p className="lp-hero__nota">Tudo pelo celular, com acesso imediato<span className="lp-so-d"> · </span><br className="lp-br-m" />Pagamento único · {OFERTA.acessoPor} de acesso</p>
        </div>

      </section>

      <Letreiro />

      {/* ── 2. Veja por dentro (vídeo ou mockup) ── */}
      <section className="lp-section lp-dentro" id="por-dentro" data-secao="o-que-encontra">
        <div className="lp-container">
          <Reveal className="lp-dentro__head">
            <span className="lp-pill">Veja por dentro</span>
            <h2 className="lp-titulo lp-titulo--grande">
              O que você vai<br /><strong>encontrar no acervo.</strong>
            </h2>
            <p>O acervo é uma plataforma que une a curadoria dos melhores anúncios do digital a uma ferramenta pra você aplicar na prática, adaptando cada anúncio pro seu&nbsp;negócio.</p>
          </Reveal>

          <Reveal className="lp-dentro__mock" delay={100}>
              {OFERTA.videoUrl ? (
                <div className="lp-video__frame">
                  {/^https?:\/\/(www\.)?(youtube\.com|youtu\.be|vimeo\.com)/.test(OFERTA.videoUrl) ? (
                    <iframe src={OFERTA.videoUrl} title="O acervo por dentro" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen loading="lazy" />
                  ) : (
                    <video src={OFERTA.videoUrl} poster={OFERTA.videoPoster} controls playsInline preload="metadata" />
                  )}
                </div>
              ) : (
                <div className="lp-mock" aria-hidden="true">
                  <div className="lp-laptop">
                    <div className="lp-laptop__screen">
                      <img src="/acervo/tela-acervo.webp" alt="" width="1000" height="641" loading="lazy" />
                    </div>
                    <div className="lp-laptop__base" />
                  </div>
                  <img className="lp-mock__celular" src="/acervo/mock-celular.webp" alt="" width="480" height="936" loading="lazy" />
                  <span className="lp-sticker lp-sticker--1">acervo vivo</span>
                </div>
              )}
          </Reveal>

          {/* Coleções */}
          <div className="lp-dentro__bloco">
            <Reveal className="lp-dentro__texto">
              <h3>{OFERTA.totalColecoes} coleções, uma pra cada <strong>momento da venda.</strong></h3>
              <p>De atrair seguidores a vender agora, com anúncios em vídeo, imagem e carrossel.</p>
            </Reveal>
            <ol className="lp-cards">
              {COLECOES.filter(c => c.slug !== 'melhores-do-mes').map((c, i) => <CardColecao key={c.slug} c={{ ...c, subtitulo: LINHAS_COLECOES[c.slug] || c.subtitulo }} index={i} />)}
            </ol>
          </div>

          {/* Filtro por tipo de negócio */}
          <div className="lp-dentro__bloco">
            <Reveal className="lp-dentro__texto">
              <h3>Dentro de cada coleção, você filtra pelo <strong>seu tipo de negócio.</strong></h3>
              <p>Você marca o seu tipo de negócio e vê só os anúncios de quem vende algo parecido com você. Sem precisar ficar garimpando na sua pasta de salvos do Instagram.</p>
            </Reveal>
            <Reveal className="lp-dentro__visual lp-dentro__visual--largo" delay={80}><FiltroTipos /></Reveal>
          </div>

          {/* A análise de cada anúncio */}
          <div className="lp-dentro__bloco">
            <Reveal className="lp-dentro__texto">
              <h3>Cada anúncio vem <strong>com uma análise.</strong></h3>
              <p>A análise explica como o anúncio foi pensado, por que ele funciona e, no final, como você pode aplicar no seu negócio.</p>
            </Reveal>
            <Reveal className="lp-dentro__visual lp-dentro__visual--largo" delay={80}>
              <figure className="lp-print">
                <img src="/acervo/analise.webp" alt="Anúncio aberto na área de membros, com a análise ao lado e o botão Fazer a minha versão" width="1676" height="1012" loading="lazy" />
              </figure>
            </Reveal>
          </div>

          {/* A ferramenta, embaixo de cada anúncio */}
          <div className="lp-dentro__bloco lp-dentro__bloco--texto">
            <Reveal className="lp-dentro__texto">
              <h3>Uma ferramenta pronta pra adaptar <strong>os anúncios ao seu negócio.</strong></h3>
              <p>Dentro de cada anúncio, embaixo da análise, você encontra o botão Fazer a minha versão. É só preencher a ficha do seu negócio e a ferramenta cria um prompt pronto pra adaptar aquele anúncio à sua comunicação.</p>
            </Reveal>
          </div>

          {/* Plataforma viva, no celular */}
          <div className="lp-dentro__bloco">
            <Reveal className="lp-dentro__texto">
              <h3>Uma plataforma viva, <strong>aberta no seu celular.</strong></h3>
              <p>O acervo está sempre sendo atualizado, com anúncios garimpados e analisados por quem entende do assunto. E todo mês os melhores anúncios do momento ganham uma coleção só deles, a Melhores do mês.</p>
            </Reveal>
            <Reveal className="lp-dentro__visual" delay={80}>
              <div className="lp-vivo" aria-hidden="true">
                <div className="lp-vivo__mes">
                  <span className="lp-vivo__kicker">Todo mês</span>
                  <strong>Melhores do mês</strong>
                  <span className="lp-vivo__linha">Curadoria nova todo mês</span>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ── 3. Como funciona, em 3 prints ── */}
      {/* ── 4. O que é + coleções ── */}
      {/* ── 4b. Fazer a minha versão (a ferramenta) ── */}
      <section className="lp-section lp-ia" id="ferramenta" data-secao="como-funciona">
        <div className="lp-container">
          <Reveal className="lp-ia__head">
            <span className="lp-pill">Como funciona</span>
            <h2 className="lp-titulo lp-titulo--grande">Três passos e o seu anúncio <strong>sai pronto pra gravar.</strong></h2>
          </Reveal>
          <ol className="lp-passos__lista">
            {PASSOS_PRINTS.map((p, i) => (
              <Reveal as="li" key={p.n} className="lp-passo" delay={i * 90}>
                <div className="lp-passo__print">
                  {p.src ? (
                    <img src={p.src} alt={p.alt} loading="lazy" />
                  ) : (
                    <span className="lp-passo__vazio" />
                  )}
                </div>
                <span className="lp-sticker lp-sticker--passo">Passo {p.n}</span>
                <h3>{p.titulo}</h3>
                <p>{p.texto}</p>
              </Reveal>
            ))}
          </ol>
          <Reveal className="lp-ia__head lp-ia__head--ferramenta">
            <span className="lp-pill">A nossa ferramenta</span>
            <h2 className="lp-titulo lp-titulo--grande">
              Primeiro você entende. <strong>Depois, a&nbsp;ferramenta <br className="lp-br-m" />escreve a&nbsp;sua&nbsp;versão.</strong>
            </h2>
            <p>
              O botão Fazer a minha versão fica <strong>logo abaixo da análise</strong> de cada anúncio. Você preenche a sua ficha uma vez e a sua IA abre com a sua versão quase&nbsp;pronta.
            </p>
          </Reveal>
          <Reveal className="lp-formula" delay={60} aria-hidden="true">
            <span className="lp-formula__item lp-formula__item--a">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/><path d="M8 11h6M11 8v6"/></svg>
              <b>A análise</b>do anúncio que você escolheu
            </span>
            <i>+</i>
            <span className="lp-formula__item lp-formula__item--b">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20h16"/><path d="M14 4l6 6-9 9H5v-6z"/></svg>
              <b>A sua ficha</b>o seu negócio, na sua voz
            </span>
            <i>=</i>
            <span className="lp-formula__item lp-formula__item--fim">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.8 5.6L19.5 9l-5.7 1.4L12 16l-1.8-5.6L4.5 9l5.7-1.4z"/><path d="M19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9z"/></svg>
              <b>A sua versão</b>pronta pra gravar
            </span>
          </Reveal>
        </div>

        <div className="lp-container lp-ia__grid">
          <ol className="lp-ia__passos">
            {FERRAMENTA_PASSOS.map((p, i) => (
              <Reveal as="li" key={p.n} className="lp-ia__passo" delay={i * 70}>
                <span className="lp-ia__num">{p.n}</span>
                <div>
                  <h3>{p.titulo}</h3>
                  <p>{p.texto}</p>
                </div>
              </Reveal>
            ))}
          </ol>
          <Reveal className="lp-ia__painel" delay={120}>
            <div className="lp-celular">
              <div className="lp-celular__tela">
                <span className="lp-celular__notch" />
                <PainelIA />
              </div>
            </div>
            <p className="lp-ia__legenda">O painel de verdade, do jeito que abre dentro de cada anúncio. Pode mexer.</p>
          </Reveal>
        </div>

        <div className="lp-container">
          <Reveal className="lp-combinado" delay={60}>
            <div className="lp-combinado__head">
              <span className="lp-pill lp-pill--terra">Regras</span>
              <h3>As regras que <em>a ferramenta segue.</em></h3>
            </div>
            <ul className="lp-combinado__lista">
              {FERRAMENTA_REGRAS.map((r) => (
                <li key={r.titulo}>
                  <strong>{r.titulo}</strong>
                  <span>{r.texto}</span>
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal className="lp-center" delay={100}>
            <Cta>Quero a ferramenta junto com o acervo</Cta>
          </Reveal>
        </div>
      </section>

      {/* ── 5. Dar uma espiadinha + bônus (marrom) ── */}
      <section className="lp-section lp-espiada" id="espiadinha" data-secao="espiadinha">
        <div className="lp-container">
          <Reveal className="lp-espiada__head">
            <span className="lp-pill lp-pill--terra">Dar uma espiadinha</span>
            <h2 className="lp-titulo lp-titulo--grande lp-titulo--claro">Separamos três anúncios <br className="lp-br-m" />do&nbsp;acervo <strong>pra você ver como&nbsp;funciona.</strong></h2>
          </Reveal>
          <div className="lp-espiada__cards">
            {ESPIADINHA.map((a, i) => (
              <Reveal as="article" key={a.marca} className={`lp-espiada__card lp-espiada__card--resumo ${i % 2 ? 'lp-espiada__card--areia' : 'lp-espiada__card--terra'}`} delay={i * 90}>
                <span className="lp-espiada__marca" aria-hidden="true">{a.marca}</span>
                <div>
                  <span className="lp-espiada__tipo">{a.tipo}</span>
                  <h3>{a.title}</h3>
                  <p className="lp-espiada__resumo">{a.analysis}</p>
                  <button type="button" className="lp-espiada__abrir" onClick={e => abrirAnalise(i, e)}>
                    Abrir o anúncio
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></svg>
                  </button>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal className="lp-espiada__bonus-head" delay={60}>
            <span className="lp-pill lp-pill--terra">Bônus</span>
            <h2 className="lp-titulo lp-titulo--grande lp-titulo--claro">E você ainda leva <br className="lp-br-m" /><strong>de bônus:</strong></h2>
          </Reveal>
          <ul className="lp-bonus__grid">
            {BONUS.map((b, i) => <CardBonus key={b.titulo} b={b} index={i} />)}
          </ul>
          <Reveal className="lp-center" delay={120}><Cta>Quero o acervo</Cta></Reveal>
        </div>
      </section>

      {/* ── 10. Depoimentos ── */}
      {DEPOIMENTOS.length > 0 && (
        <section className="lp-section lp-depo">
          <div className="lp-container">
            <Reveal className="lp-depo__head">
              <span className="lp-pill">Quem já entrou</span>
              <h2 className="lp-titulo lp-titulo--grande">O que elas estão <strong>falando do acervo.</strong></h2>
            </Reveal>
            <ul className="lp-depo__grid">
              {DEPOIMENTOS.map((d, i) => (
                <Reveal as="li" key={i} className="lp-depo__card" delay={i * 70}>
                  <p>“{d.texto}”</p>
                  <footer><strong>{d.nome}</strong>{d.nicho && <span> · {d.nicho}</span>}</footer>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* ── 8. Investimento ── */}
      <section className="lp-section lp-invest" id="oferta" data-secao="preco">
        <Reveal className="lp-container lp-container--narrow lp-invest__inner">
          <Reveal className="lp-head">
            <span className="lp-pill">Investimento</span>
            <h2 className="lp-titulo lp-titulo--grande">O seu investimento <br className="lp-br-m" /><strong>pra entrar no acervo.</strong></h2>
          </Reveal>
          <div className="lp-ticket">
          <div className="lp-ticket__topo">
          {oferta.precoDe && (
            <p className="lp-invest__de">de <s>{oferta.precoDe}</s> por</p>
          )}
          <div className="lp-carimbo">
            <Selo id="selo-preco" texto={`${(oferta.precoNota || 'oferta').toLowerCase()} ✦ ${(oferta.precoNota || 'oferta').toLowerCase()} ✦ `} className="lp-selo--preco" justa />
            <p className="lp-invest__preco"><small>{oferta.preco.replace(/[\d.,]+$/, '').trim()}</small>{oferta.preco.match(/[\d.,]+$/)?.[0]}</p>
          </div>
          <p className="lp-invest__detalhe">
            {oferta.parcelas ? <strong>{oferta.parcelas}</strong> : `${OFERTA.acessoPor} de acesso, pagamento único`}
          </p>
          {oferta.reforco && <p className="lp-invest__reforco">{oferta.reforco}</p>}
          </div>
          <div className="lp-ticket__corte" aria-hidden="true" />
          <div className="lp-ticket__base">
          <span className="lp-ticket__rotulo">O que você recebe</span>
          <ul className="lp-incluso" aria-label="O que está incluído">
            {INCLUSO.map((item, i) => (
              <li key={i}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <Cta variante="teal" largo checkout>Quero o acervo</Cta>
          <ul className="lp-selos" aria-label="Garantias">
            <li>Acesso imediato</li>
            <li>Pix ou cartão</li>
            <li>Pagamento seguro</li>
          </ul>
          </div>
          </div>
        </Reveal>
      </section>

      {/* ── 2. Pra quem é ── */}
      <section className="lp-section lp-praquem" data-secao="pra-quem">
        <i className="lp-ondas lp-ondas--praquem" aria-hidden="true" />
        <div className="lp-container">
          <Reveal className="lp-head">
            <span className="lp-pill lp-pill--terra">Pra quem é</span>
            <h2 className="lp-titulo lp-titulo--grande">O acervo é pra você que<strong>…</strong></h2>
          </Reveal>
          <ul className="lp-checks">
            {PRA_QUEM.map((item, i) => (
              <Reveal as="li" key={i} className={`lp-adesivo lp-adesivo--${i % 3}`} delay={i * 50}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>
                <span>{item}</span>
              </Reveal>
            ))}
          </ul>
          <Reveal delay={120}><Cta largo>Quero o acervo</Cta></Reveal>
        </div>
      </section>

      {/* ── 10. Fechamento: cenário A x cenário B ── */}
      <section className="lp-section lp-cenarios" data-secao="30-dias">
        <div className="lp-container lp-container--narrow">
          <Reveal className="lp-head">
            <span className="lp-pill">Na prática</span>
            <h2 className="lp-titulo lp-titulo--grande">Daqui a 30 dias,<br /><strong>onde você vai estar?</strong></h2>
          </Reveal>
          <div className="lp-cenarios__grid">
            {CENARIOS.map((c, i) => (
              <Reveal as="article" key={c.letra} className={`lp-cenario lp-cenario--${c.letra.toLowerCase()}`} delay={i * 100}>
                <span className="lp-cenario__kicker">Cenário {c.letra}</span>
                <h3>{c.titulo}</h3>
                <ul>
                  {c.itens.map((item, j) => <li key={j}>{item}</li>)}
                </ul>
              </Reveal>
            ))}
          </div>
          <Reveal delay={120}><Cta largo>Quero anúncios que vendem</Cta></Reveal>
        </div>
      </section>

      {/* ── Garantia ── */}
      <section className="lp-section lp-garantia-sec">
        <div className="lp-container lp-container--narrow">
          <Reveal className="lp-garantia">
            <span className="lp-garantia__selo" aria-hidden="true">
              <strong>{OFERTA.garantiaDias}</strong>
              <small>dias</small>
            </span>
            <div className="lp-garantia__texto">
              <h3>Garantia de <em>{OFERTA.garantiaDias} dias.</em></h3>
              <p>Se o acervo não fizer sentido pra você, é só pedir o reembolso dentro de {OFERTA.garantiaDias} dias. Você recebe 100% do seu investimento de volta.</p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ── Quem faz o acervo ── */}
      <section className="lp-section lp-quem" id="quem" data-secao="quem-faz">
        <i className="lp-ondas lp-ondas--quem" aria-hidden="true" />
        <div className={`lp-container lp-quem__grid ${semFotos ? 'lp-quem__grid--so-texto' : ''}`}>
          {/* Na versão 2 (anúncios) a seção vai só com o texto, sem a colagem de fotos */}
          {!semFotos && (
            <Reveal className="lp-quem__colagem" aria-hidden="true">
              {QUEM_FOTOS.map((f, i) => (
                <figure key={f.src} className={`lp-quem__foto lp-quem__foto--${i + 1}`}>
                  <img src={f.src} alt={f.alt} loading="lazy" onError={e => { e.currentTarget.parentElement.classList.add('is-vazia') }} />
                  <figcaption>{f.alt}</figcaption>
                </figure>
              ))}
            </Reveal>
          )}
          <Reveal className="lp-quem__texto" delay={semFotos ? 0 : 100}>
            <span className="lp-pill">Quem faz o acervo</span>
            <h2 className="lp-titulo lp-titulo--grande lp-quem__nomes">Flora Tavares <em>&amp;</em> Ingrid Andrade</h2>
            <p className="lp-quem__lead">
              Amigas da vida, parceiras de projetos, <strong>estrategistas digitais, gestoras de tráfego e crias dos&nbsp;bastidores.</strong>
            </p>
            <p>
              <strong>Há mais de 6 anos</strong> trabalhamos com tráfego pago e estratégia digital para negócios locais, prestadoras de serviço, infoprodutoras e e-commerce. Nesse tempo, vimos de perto <strong>o que faz um anúncio vender</strong> e o que faz ele passar batido.
            </p>
            <p>
              O acervo nasceu dessa experiência. É a nossa curadoria de anúncios, <strong>um projeto vivo</strong>, feito pra você ter <strong>referências novas</strong>, garimpadas e selecionadas por quem entende do assunto, e aproveitar o que levamos anos pra aprender.
            </p>
            <p>
              Acreditamos em entregar pronto, mas também em desenvolver a sua leitura. Por isso <strong>analisamos cada anúncio</strong>, pra você aprender junto com a gente. E como no digital o tempo é rei, criamos uma <strong>ferramenta exclusiva</strong> que transforma as suas referências favoritas em anúncios feitos pro seu negócio.
            </p>
          </Reveal>
        </div>
      </section>

      {/* ── 9. FAQ ── */}
      <section className="lp-section lp-faq" data-secao="faq">
        <div className="lp-container lp-container--narrow">
          <Reveal className="lp-faq__head">
            <span className="lp-pill lp-pill--terra">Dúvidas</span>
            <h2 className="lp-titulo lp-titulo--grande lp-titulo--claro">Perguntas <strong>frequentes</strong></h2>
          </Reveal>
          <Reveal className="lp-faq__lista">
            {FAQ.map((item, i) => {
              const open = aberta === i
              return (
                <div key={item.q} className={`lp-faq__item ${open ? 'is-open' : ''}`}>
                  <button
                    type="button"
                    className="lp-faq__q"
                    aria-expanded={open}
                    aria-controls={`faq-${i}`}
                    onClick={() => setAberta(open ? -1 : i)}
                  >
                    <span>{item.q}</span>
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
                  </button>
                  <div id={`faq-${i}`} className="lp-faq__a" aria-hidden={!open}>
                    <div><p>{item.a}</p></div>
                  </div>
                </div>
              )
            })}
          </Reveal>
        </div>
      </section>

      {/* ── Rodapé ── */}
      <footer className="lp-fim">
        <div className="lp-container lp-container--narrow lp-fim__inner">
          <Logo className="lp-logo--rodape" />
          <div className="lp-rodape">
            <span>© {new Date().getFullYear()} AVVA Hub</span>
            <Link to="/privacidade">Privacidade</Link>
            <Link to="/login">Já sou aluna</Link>
          </div>
        </div>
      </footer>
      </div>
      </div>

      {/* ── Pop-up: prévia do anúncio aberto, como na área de membros ── */}
      {analiseAberta !== null && (() => {
        const a = ESPIADINHA[analiseAberta]
        const paragrafos = a.analysis.split(/\n+/).map(t => t.trim()).filter(Boolean)
        const ir = passo => setAnaliseAberta((analiseAberta + passo + ESPIADINHA.length) % ESPIADINHA.length)
        return createPortal(
          <div className="acv-modal lp-admodal" role="dialog" aria-modal="true" aria-label={a.title} onPointerDown={e => { if (e.target === e.currentTarget) fecharAnalise() }}>
            <div key={a.id} className="acv-modal__panel">
              <button ref={fecharRef} type="button" className="acv-modal__close" onClick={() => fecharAnalise()} aria-label="Fechar">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
              <div className="acv-modal__media" data-media={a.media_type} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
                <div className="acv-modal__phone">
                  <DriveEmbed key={a.id} url={a.drive_url} title={a.title} mediaType={a.media_type} />
                </div>
                <button type="button" className="acv-modal__arrow acv-modal__arrow--prev" onClick={() => ir(-1)} aria-label="Anterior">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
                </button>
                <button type="button" className="acv-modal__arrow acv-modal__arrow--next" onClick={() => ir(1)} aria-label="Próximo">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
                </button>
              </div>
              <div className="acv-modal__content">
                <div className="acv-modal__handle" aria-hidden="true" />
                <div className="acv-modal__topline">
                  <span className="acv-modal__eyebrow">{a.colecao}</span>
                  <span className="acv-modal__position">{analiseAberta + 1} de {ESPIADINHA.length}</span>
                </div>
                <h2 className="acv-modal__title">{a.title}</h2>
                <div className="acv-modal__tags">
                  {itemTypeLabel(a) && <Tag type="teal">{itemTypeLabel(a)}</Tag>}
                  {a.niches.map(n => <Tag key={n}>{NICHE_LABELS[n] || n}</Tag>)}
                </div>
                <section className="acv-modal__analysis">
                  <h3>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z"/></svg>
                    Por que funciona
                  </h3>
                  {paragrafos.map((t, i) => <p key={i}>{t}</p>)}
                  <CopyButton text={a.analysis} label="Copiar análise" />
                </section>
                <div className="lp-previa__adapt">
                  <AdaptPanel ad={a} collectionTitle={a.colecao} collectionSlug="melhores-do-mes" previa />
                </div>
                <p className="lp-previa__adapt-nota">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
                  Aqui é só uma prévia. Dentro do acervo, você preenche a ficha e esse painel monta o prompt com a análise e abre na sua IA.
                </p>
              </div>
            </div>
          </div>,
          document.body
        )
      })()}

    </div>
    </OfertaContext.Provider>
  )
}
