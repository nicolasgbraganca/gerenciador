-- Índices para consultas usadas pelo painel (dashboard, listagens e histórico).
create index if not exists produtos_vendido_criado_em_idx
  on public.produtos (vendido, criado_em desc);

create index if not exists vendas_vendido_em_idx
  on public.vendas (vendido_em desc);

create index if not exists vendas_nao_anuladas_vendido_em_idx
  on public.vendas (vendido_em desc)
  where anulada = false;

create index if not exists despesas_data_idx
  on public.despesas (data desc);
