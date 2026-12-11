// Cada produto tem a própria casa no admin, sempre com as mesmas quatro abas:
// Conteúdo (o que a aluna vê), Métricas, Andamento (tarefas e alterações) e Configurações.
// As alunas não ficam dentro do produto: a lista é uma só, em /admin/alunas.
// Andamento é igual em todo produto: as tarefas e a linha do tempo de alterações
const ANDAMENTO = [
  { to: 'tarefas', label: 'Tarefas' },
  { to: 'alteracoes', label: 'Alterações' },
]

export const PRODUCTS = {
  acervo: {
    slug: 'acervo',
    title: 'Acervo de Anúncios',
    type: 'Produto principal',
    description: 'Anúncios organizados por objetivo, com a análise do porquê cada um funciona.',
    image: '/produtos/acervo-de-anuncios.png',
    gradient: 'linear-gradient(135deg, #1A6868 0%, #3F7A66 40%, #C98A5E 100%)',
    conteudo: [
      { to: 'anuncios', label: 'Anúncios' },
      { to: 'paginas', label: 'Páginas' },
      { to: 'colecoes', label: 'Coleções e capas' },
      { to: 'sugestoes', label: 'Sugestões' },
    ],
    andamento: ANDAMENTO,
    configuracoes: [
      { to: 'versoes', label: 'Versões da página' },
      { to: 'utm', label: 'Links com UTM' },
      { to: 'emails', label: 'E-mails' },
    ],
  },
  kit: {
    slug: 'kit',
    title: 'Kit de Execução',
    type: 'Order bump',
    description: 'A estrutura e o super prompt de cada tipo de anúncio, mais ganchos, narrativas e ângulos prontos.',
    image: null,
    gradient: 'linear-gradient(135deg, #965E41 0%, #C98A5E 55%, #D4B99A 100%)',
    conteudo: [
      { to: 'itens', label: 'Itens do Kit' },
    ],
    andamento: ANDAMENTO,
    configuracoes: [],
  },
  mentoria: {
    slug: 'mentoria',
    title: 'Mentoria',
    type: 'Aplicação',
    description: 'Quem se aplicou pelo formulário, com status, notas e o histórico de cada conversa.',
    image: null,
    gradient: 'linear-gradient(135deg, #0C4747 0%, #1A6868 55%, #3F7A66 100%)',
    conteudo: [
      { to: 'aplicacoes', label: 'Aplicações' },
    ],
    andamento: ANDAMENTO,
    configuracoes: [
      { to: 'emails', label: 'E-mails' },
    ],
  },
}

// As quatro abas de todo produto, na ordem em que aparecem
export const PRODUCT_TABS = [
  { to: 'conteudo', label: 'Conteúdo' },
  { to: 'metricas', label: 'Métricas' },
  { to: 'andamento', label: 'Andamento' },
  { to: 'configuracoes', label: 'Configurações' },
]

export const productPath = (slug, ...rest) => ['/admin/produtos', slug, ...rest].filter(Boolean).join('/')
