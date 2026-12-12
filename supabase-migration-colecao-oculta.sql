-- Ocultar uma coleção da área das alunas sem apagar (botão no admin).
-- Pode rodar mais de uma vez.

alter table collections add column if not exists hidden boolean not null default false;
