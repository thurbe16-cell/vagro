-- Cópia de segurança semanal dentro do próprio banco. Guarda as 8 últimas.
create table privado.copias (dia date primary key default current_date, dados jsonb not null, em timestamptz not null default now());
alter table privado.copias enable row level security;
create function privado.copiar() returns void language plpgsql security definer set search_path = '' as $$
declare t text; d jsonb := '{}'; x jsonb;
begin
  foreach t in array array['produtores','propriedades','areas','estoque_itens','estoque_movimentos','cultivos','colheitas','orcamentos','lotes','rebanho_eventos',
    'producao_leite','leite_vendas','maquinas','maquina_eventos','operacoes','operacao_insumos','lancamentos','tarefas','visitas','relatorios','perfis','permissoes'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(y)), ''[]'') from public.%I y', t) into x;
    d := d || jsonb_build_object(t, x);
  end loop;
  insert into privado.copias (dia, dados) values (current_date, d) on conflict (dia) do update set dados = excluded.dados, em = now();
  delete from privado.copias where dia not in (select dia from privado.copias order by dia desc limit 8);
end $$;
create function public.ultima_copia() returns timestamptz language sql stable security definer set search_path = '' as
$$ select case when public.eh_admin() then (select max(em) from privado.copias) end $$;
create function public.copiar_agora() returns timestamptz language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_admin() then raise exception 'Só o administrador faz a cópia.' using errcode = '42501'; end if;
  perform privado.copiar(); return now();
end $$;
revoke execute on function privado.copiar(), public.ultima_copia(), public.copiar_agora() from public, anon, authenticated;
grant execute on function public.ultima_copia(), public.copiar_agora() to authenticated;
-- agenda: domingo, 3h17 de Brasília (só existe no Supabase; nos testes locais este trecho é ignorado)
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('vagro-copia', '17 6 * * 0', 'select privado.copiar()');
  end if;
end $$;
