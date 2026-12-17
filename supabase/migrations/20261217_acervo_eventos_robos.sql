-- Eventos de robôs da Meta (revisão de anúncio, checagem de link) movidos pra fora do painel.
-- Guardados aqui em vez de apagados, pra poder conferir ou voltar. Daqui pra frente o coletor
-- nem grava (lib/robos.js).
create table if not exists public.acervo_eventos_robos (like public.acervo_eventos including all);
alter table public.acervo_eventos_robos add column if not exists motivo text;
alter table public.acervo_eventos_robos add column if not exists movido_em timestamptz not null default now();
alter table public.acervo_eventos_robos enable row level security;
