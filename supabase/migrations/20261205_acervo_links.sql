-- Links com UTM salvos no admin, pra equipe não se perder: cada link tem nome, canal e quem criou.
-- As visitas e vendas de cada link são calculadas na hora, cruzando as UTMs com acervo_eventos e acervo_vendas.
create table if not exists public.acervo_links (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  nome text not null,
  grupo text not null default 'organico',
  canal text not null default '',
  versao text,
  rota text not null default '/acervo-de-anuncios',
  utm_source text not null default '',
  utm_medium text not null default '',
  utm_campaign text not null default '',
  utm_term text not null default '',
  link text not null,
  quem text not null default ''
);
alter table public.acervo_links enable row level security;
-- Quem postou (orgânico) ou o anúncio (Meta) vai no utm_content
alter table public.acervo_links add column if not exists utm_content text not null default '';
