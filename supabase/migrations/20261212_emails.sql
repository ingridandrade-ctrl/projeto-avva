-- Admin > Configurações > E-mails (etapa 5a): e-mails automáticos editáveis no Hub.
--
-- Cole no SQL Editor do Supabase e rode uma vez. Pode rodar de novo sem estragar nada
-- (tudo é "if not exists" / "on conflict do nothing"). Não mexe em nenhuma tabela que a
-- aluna usa e não desliga nenhum e-mail.
--
-- O que cria:
--   emails_automaticos   um e-mail por linha. Os cinco de hoje entram marcados como
--                        "usa_padrao": o envio continua usando o texto do código até
--                        alguém editar e salvar. Sem a tabela, ou com ela fora do ar,
--                        o envio também usa o código. Nenhum e-mail para por causa disso.
-- Permissão: só o servidor (chave de serviço). A aluna não enxerga nada disso.

create table if not exists public.emails_automaticos (
  id text primary key,                                   -- boas_vindas, abandono, pix, recusado, aplicacao_nova, ou gerado
  produto text not null default 'acervo',                -- acervo, kit, mentoria
  fase text not null default 'leads' check (fase in ('boas_vindas', 'leads', 'alunas', 'equipe')),
  gatilho text not null default 'avulso',                -- compra_aprovada, abandono, pix_gerado, recusado, aplicacao_nova, avulso
  nome text not null,
  ativo boolean not null default true,
  padrao boolean not null default false,                 -- um dos cinco originais: não pode ser excluído
  usa_padrao boolean not null default false,             -- true: o envio usa a função do código, não o corpo daqui
  modo text not null default 'texto' check (modo in ('texto', 'html')),
  layout text not null default 'cabecalho',              -- carta, cabecalho, equipe, nenhum
  assunto text not null default '',
  remetente_nome text not null default '',
  remetente_email text not null default '',
  responder_para text not null default '',
  destinatarios text not null default '',                -- só nos avisos internos: e-mails separados por vírgula
  corpo text not null default '',                        -- texto no formato do Hub, ou HTML
  historico jsonb not null default '[]',                 -- últimas versões salvas, pra recuperar
  atualizado_por text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists emails_automaticos_gatilho_idx on public.emails_automaticos (gatilho, ativo);

alter table public.emails_automaticos enable row level security;
-- sem políticas: só a chave de serviço (as funções da Vercel) lê e grava

insert into public.emails_automaticos (id, produto, fase, gatilho, nome, padrao, usa_padrao, layout) values
  ('boas_vindas',    'acervo',   'boas_vindas', 'compra_aprovada', 'Boas-vindas ao Acervo',     true, true, 'carta'),
  ('abandono',       'acervo',   'leads',       'abandono',        'Carrinho abandonado',       true, true, 'cabecalho'),
  ('pix',            'acervo',   'leads',       'pix_gerado',      'Pix gerado',                true, true, 'cabecalho'),
  ('recusado',       'acervo',   'leads',       'recusado',        'Cartão recusado',           true, true, 'cabecalho'),
  ('aplicacao_nova', 'mentoria', 'equipe',      'aplicacao_nova',  'Aviso de aplicação nova',   true, true, 'equipe')
on conflict (id) do nothing;
