-- Rastreio e versões da página de vendas do Acervo.
-- Tabelas novas, nada do que já existe muda.

-- Versões da página de vendas (a aba "Testes" da planilha)
create table if not exists public.acervo_versoes (
  id text primary key,                      -- '1', '2'... é o que vai no utm_content
  codigo text not null default '',          -- T00, T01...
  nome text not null default '',
  rota text not null,                       -- /acervo-de-anuncios, /acervo-de-anuncios-2
  status text not null default 'ativa',     -- ativa | pausada | arquivada
  preco text not null default 'R$ 87',
  preco_de text not null default 'R$ 127',
  preco_nota text not null default 'Preço de lançamento',
  reforco text not null default '',
  checkout_url text not null default '',
  o_que_muda text not null default '',
  inicio date,
  fim date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Configurações simples (ex.: pixel_id da Meta)
create table if not exists public.acervo_config (
  chave text primary key,
  valor text not null default '',
  publico boolean not null default false,   -- true: a página pública pode ler
  updated_at timestamptz not null default now()
);

-- Eventos da página de vendas (visita, seção vista, clique, abandono de checkout)
create table if not exists public.acervo_eventos (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  tipo text not null,
  visitante text,
  sessao text,
  variante text,
  rota text,
  url text,
  referrer text,
  utm_source text, utm_medium text, utm_campaign text, utm_term text, utm_content text,
  fbclid text, fbp text, fbc text,
  cidade text, estado text, pais text,
  dispositivo text,
  user_agent text,
  dados jsonb not null default '{}'::jsonb
);
create index if not exists acervo_eventos_created_idx on public.acervo_eventos (created_at desc);
create index if not exists acervo_eventos_visitante_idx on public.acervo_eventos (visitante);
create index if not exists acervo_eventos_tipo_idx on public.acervo_eventos (tipo, created_at desc);

-- Vendas e pedidos que a Cakto manda pelo webhook (um registro por pedido, atualizado a cada evento)
create table if not exists public.acervo_vendas (
  pedido_id text primary key,
  ref_id text,
  evento text,                              -- último evento recebido
  status text,
  visitante text,                           -- vem no sck do link do checkout
  variante text,                            -- vem no utm_content
  valor numeric, valor_base numeric, taxas numeric, desconto numeric,
  metodo text, parcelas integer, cupom text,
  email text, nome text, telefone text, documento text,
  cidade text, estado text, pais text, cep text,
  utm_source text, utm_medium text, utm_campaign text, utm_term text, utm_content text, sck text,
  fbp text, fbc text,
  produto text, oferta text, afiliado text, tipo_oferta text,
  checkout_url text,
  criado_em timestamptz, pago_em timestamptz, reembolsado_em timestamptz, chargeback_em timestamptz,
  dados jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists acervo_vendas_criado_idx on public.acervo_vendas (criado_em desc);
create index if not exists acervo_vendas_status_idx on public.acervo_vendas (status);

-- Log de mudanças (a aba "Log de mudanças")
create table if not exists public.acervo_mudancas (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  versao text,
  o_que_mudou text not null,
  por_que text not null default '',
  quem text not null default ''
);

-- Segurança: a página pública só lê versões e configurações públicas; o resto só pelo servidor (chave de serviço)
alter table public.acervo_versoes enable row level security;
alter table public.acervo_config enable row level security;
alter table public.acervo_eventos enable row level security;
alter table public.acervo_vendas enable row level security;
alter table public.acervo_mudancas enable row level security;

drop policy if exists "Versões visíveis pra todos" on public.acervo_versoes;
create policy "Versões visíveis pra todos" on public.acervo_versoes for select using (true);
drop policy if exists "Config pública visível pra todos" on public.acervo_config;
create policy "Config pública visível pra todos" on public.acervo_config for select using (publico = true);

-- Versões iniciais
insert into public.acervo_versoes (id, codigo, nome, rota, status, preco, preco_de, preco_nota, reforco, checkout_url, o_que_muda, inicio)
values
  ('1', 'T00', 'Versão 1 (oficial)', '/acervo-de-anuncios', 'ativa', 'R$ 87', 'R$ 127', 'Preço de lançamento',
   'Dá menos de R$ 0,25 por dia. Um anúncio que não vende custa beeeem mais que isso.', 'https://pay.cakto.com.br/kcpowk4_1253735', 'Linha de base', current_date),
  ('2', 'T01', 'Versão 2 (anúncios)', '/acervo-de-anuncios-2', 'ativa', 'R$ 67', 'R$ 127', 'Preço de lançamento',
   'Dá menos de R$ 0,20 por dia. Um anúncio que não vende custa beeeem mais que isso.', 'https://pay.cakto.com.br/38gyimx', 'Preço: R$ 67 em vez de R$ 87', current_date)
on conflict (id) do nothing;

insert into public.acervo_config (chave, valor, publico) values ('pixel_id', '', true) on conflict (chave) do nothing;

-- IP da visita, pra completar os eventos do webhook (que chegam do servidor da Cakto, sem IP)
alter table public.acervo_eventos add column if not exists ip text;
