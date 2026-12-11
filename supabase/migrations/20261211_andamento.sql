-- Admin > Andamento (etapa 3): Tarefas e Alterações de cada produto.
--
-- Cole no SQL Editor do Supabase e rode uma vez. Pode rodar de novo sem estragar nada
-- (tudo é "if not exists"). Não mexe em nenhuma tabela que a aluna usa.
--
-- O que cria:
--   tarefas              a lista de tarefas de cada produto (completa desde já: subtarefas,
--                        checklist, etiquetas, repetição, dependência, links)
--   tarefa_comentarios   comentários de cada tarefa
-- O que muda:
--   acervo_mudancas      ganha produto, origem (automática ou manual), tipo, valor antes e
--                        depois e referência, pra virar a linha do tempo de qualquer produto.
--                        As linhas que já existem continuam valendo como Acervo, manual.
-- Permissão: só admin (as alunas não enxergam nada disso).

create table if not exists public.tarefas (
  id uuid primary key default gen_random_uuid(),
  produto text not null default 'acervo',                 -- acervo, kit, mentoria
  titulo text not null,
  descricao text not null default '',
  responsavel text not null default '',                   -- ingrid, flora, ambas ou vazio
  status text not null default 'a_fazer' check (status in ('a_fazer', 'fazendo', 'esperando', 'feito')),
  prioridade text not null default 'normal' check (prioridade in ('baixa', 'normal', 'alta', 'urgente')),
  inicio date,
  entrega date,
  concluida_em timestamptz,
  etiquetas text[] not null default '{}',
  checklist jsonb not null default '[]',                  -- [{ "texto": "...", "feito": false }]
  links jsonb not null default '[]',                      -- [{ "rotulo": "...", "url": "https://..." }]
  tarefa_mae uuid references public.tarefas(id) on delete cascade,   -- subtarefa de
  depende_de uuid references public.tarefas(id) on delete set null,  -- só começa depois de
  repeticao text not null default '' check (repeticao in ('', 'diaria', 'semanal', 'quinzenal', 'mensal')),
  ordem integer not null default 0,
  criada_por text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tarefas_produto_status_idx on public.tarefas (produto, status);
create index if not exists tarefas_entrega_idx on public.tarefas (entrega);
create index if not exists tarefas_mae_idx on public.tarefas (tarefa_mae);

create table if not exists public.tarefa_comentarios (
  id uuid primary key default gen_random_uuid(),
  tarefa_id uuid not null references public.tarefas(id) on delete cascade,
  texto text not null,
  autor text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists tarefa_comentarios_tarefa_idx on public.tarefa_comentarios (tarefa_id);

-- A linha do tempo passa a servir todos os produtos
alter table public.acervo_mudancas add column if not exists produto text not null default 'acervo';
alter table public.acervo_mudancas add column if not exists origem text not null default 'manual';   -- manual ou automatico
alter table public.acervo_mudancas add column if not exists tipo text not null default '';           -- venda, reembolso, anuncio, pagina, importacao, preco, checkout, status, versao, campanha, decisao, observacao
alter table public.acervo_mudancas add column if not exists antes text;
alter table public.acervo_mudancas add column if not exists depois text;
alter table public.acervo_mudancas add column if not exists ref text;                                -- id do pedido, do anúncio, da versão...
alter table public.acervo_mudancas add column if not exists dados jsonb;
create index if not exists acervo_mudancas_produto_idx on public.acervo_mudancas (produto, created_at desc);

-- Segurança: só admin. O servidor (chave de serviço) passa por cima disso nos registros automáticos.
alter table public.tarefas enable row level security;
alter table public.tarefa_comentarios enable row level security;
alter table public.acervo_mudancas enable row level security;

drop policy if exists "Admin gerencia tarefas" on public.tarefas;
create policy "Admin gerencia tarefas" on public.tarefas
  for all to authenticated
  using (exists (select 1 from public.users where id = auth.uid() and is_admin = true))
  with check (exists (select 1 from public.users where id = auth.uid() and is_admin = true));

drop policy if exists "Admin gerencia comentários de tarefas" on public.tarefa_comentarios;
create policy "Admin gerencia comentários de tarefas" on public.tarefa_comentarios
  for all to authenticated
  using (exists (select 1 from public.users where id = auth.uid() and is_admin = true))
  with check (exists (select 1 from public.users where id = auth.uid() and is_admin = true));

drop policy if exists "Admin lê alterações" on public.acervo_mudancas;
create policy "Admin lê alterações" on public.acervo_mudancas
  for select to authenticated
  using (exists (select 1 from public.users where id = auth.uid() and is_admin = true));

drop policy if exists "Admin registra alterações" on public.acervo_mudancas;
create policy "Admin registra alterações" on public.acervo_mudancas
  for insert to authenticated
  with check (exists (select 1 from public.users where id = auth.uid() and is_admin = true));

-- Só o que foi registrado na mão pode ser apagado; o automático fica como histórico
drop policy if exists "Admin apaga alterações manuais" on public.acervo_mudancas;
create policy "Admin apaga alterações manuais" on public.acervo_mudancas
  for delete to authenticated
  using (origem = 'manual' and exists (select 1 from public.users where id = auth.uid() and is_admin = true));
