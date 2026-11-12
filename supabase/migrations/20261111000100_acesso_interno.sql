-- Remove os acessos anonimos que existiam para o catalogo e propostas publicas.
-- Contas autenticadas sao provisionadas pela equipe no Supabase; mantenha o
-- cadastro publico de usuarios desativado nas configuracoes de Auth.

drop policy if exists "catalogo le produtos disponiveis" on public.produtos;
revoke select (id, nome, preco, descricao, fotos, vendido, criado_em)
  on public.produtos from anon;
revoke all on public.produtos from anon, public;

drop policy if exists "publico envia propostas" on public.propostas;
drop policy if exists "dono le propostas" on public.propostas;
revoke all on public.propostas from anon, authenticated, public;
revoke insert (produto_id, nome, telefone, email, tipo, mensagem, desc_venda, valor_venda, foto_venda)
  on public.propostas from anon;
do $$
declare seq text;
begin
  seq := pg_get_serial_sequence('public.propostas', 'id');
  if seq is not null then execute format('revoke all on sequence %s from anon', seq::regclass); end if;
end $$;

drop policy if exists "publico pode ler contato da loja" on public.configuracoes_loja;
drop policy if exists "dono pode gerenciar configuracoes" on public.configuracoes_loja;
revoke select (id, name, phone, email) on public.configuracoes_loja from anon;
revoke all on public.configuracoes_loja from anon, authenticated, public;

-- Mantem leitura e gravacao das tabelas operacionais apenas para usuarios logados.
grant select, insert, update, delete on public.produtos to authenticated;
grant select, insert, update on public.vendas to authenticated;
grant select, insert, update, delete on public.despesas to authenticated;

-- Fotos de produtos tambem ficam visiveis apenas a funcionarios autenticados.
drop policy if exists "imagens publicas legiveis" on storage.objects;
drop policy if exists "funcionarios leem imagens" on storage.objects;
create policy "funcionarios leem imagens" on storage.objects for select to authenticated
  using (bucket_id = 'imagens-loja');
update storage.buckets set public = false where id = 'imagens-loja';

-- IDs de vendas podem ser UUID ou inteiros, conforme o schema anterior do projeto.
-- Comparar pelo texto permite anular vendas sem assumir o tipo do identificador.
drop function if exists public.anular_venda(uuid);
drop function if exists public.anular_venda(text);
create function public.anular_venda(p_venda_id text)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  venda public.vendas%rowtype;
begin
  if auth.uid() is null then raise exception 'Autenticação necessária'; end if;

  select * into venda
  from public.vendas
  where id::text = p_venda_id
  for update;

  if not found or venda.anulada then raise exception 'Venda não encontrada ou já anulada'; end if;

  update public.vendas set anulada = true where id::text = p_venda_id;
  update public.produtos set vendido = false where id = venda.produto_id;
end;
$$;

revoke all on function public.anular_venda(text) from public, anon;
grant execute on function public.anular_venda(text) to authenticated;
