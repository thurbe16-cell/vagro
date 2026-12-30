-- VAgro 3 — estrutura, permissões e integrações
-- Regra geral: nada é apagado de verdade. "excluido_em" preenchido = item na lixeira.
-- Movimentos de estoque e lançamentos financeiros gerados por outro módulo guardam a origem
-- (origem_tabela, origem_id) com índice único: a mesma aplicação nunca lança duas vezes.

create schema if not exists privado;
revoke all on schema privado from public;

-- ───────────── acesso ─────────────
create table privado.acessos_permitidos (
  email text primary key check (email = lower(email)),
  papel text not null default 'tecnico' check (papel in ('admin','tecnico','leitura')),
  codigo_hash bytea, codigo_expira timestamptz, tentativas int not null default 0,
  aberto_ate timestamptz, criado_em timestamptz not null default now()
);
create table public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique, nome text not null, telefone text, registro_profissional text,
  papel text not null default 'tecnico' check (papel in ('admin','tecnico','leitura')),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now()
);

-- ───────────── cadastros ─────────────
create table public.produtores (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 160),
  documento text check (documento ~ '^(\d{11}|\d{14})$'),
  telefone text, email text, cidade text, uf text check (uf ~ '^[A-Z]{2}$'),
  status text not null default 'ativo' check (status in ('ativo','inativo')), observacoes text
);
create table public.propriedades (
  id uuid primary key default gen_random_uuid(),
  produtor_id uuid not null references public.produtores(id),
  nome text not null check (length(trim(nome)) between 2 and 160),
  municipio text, uf text check (uf ~ '^[A-Z]{2}$'), inscricao text,
  area_total numeric(12,2) not null check (area_total > 0),
  area_pastagem numeric(12,2) check (area_pastagem >= 0),
  atividades text[] not null default '{}',
  rateio_leite numeric(5,2) not null default 50 check (rateio_leite between 0 and 100),
  meta_margem numeric(5,2) check (meta_margem between 0 and 100),
  meta_custo_litro numeric(12,4) check (meta_custo_litro > 0),
  observacoes text,
  check (area_pastagem is null or area_pastagem <= area_total)
);
create table public.permissoes (
  user_id uuid not null references public.perfis(id) on delete cascade,
  propriedade_id uuid not null references public.propriedades(id) on delete cascade,
  nivel text not null default 'leitura' check (nivel in ('leitura','edicao')),
  criado_em timestamptz not null default now(),
  primary key (user_id, propriedade_id)
);
create table public.areas (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id),
  nome text not null check (length(trim(nome)) between 1 and 120),
  uso text not null check (uso in ('Lavoura','Pastagem','Recria','Silagem','Instalações','Reserva')),
  area_ha numeric(12,2) not null check (area_ha > 0),
  cobertura text, observacoes text, unique (id, propriedade_id)
);

-- ───────────── estoque ─────────────
create table public.estoque_itens (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id),
  nome text not null check (length(trim(nome)) between 2 and 160),
  categoria text not null, unidade text not null,
  estoque_minimo numeric(14,3) not null default 0 check (estoque_minimo >= 0),
  validade date, local text, observacoes text,
  saldo numeric(14,3) not null default 0, custo_medio numeric(14,4) not null default 0,
  unique (id, propriedade_id)
);
create table public.estoque_movimentos (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id),
  item_id uuid not null, data date not null default current_date,
  tipo text not null check (tipo in ('entrada','saida','ajuste')),
  quantidade numeric(14,3) not null check (quantidade <> 0 and (tipo = 'ajuste' or quantidade > 0)),
  custo_unitario numeric(14,4) check (custo_unitario >= 0),
  atividade text not null default 'geral' check (atividade in ('leite','corte','ambas','agricola','geral')),
  fornecedor text, documento text, observacoes text, origem_tabela text, origem_id uuid,
  foreign key (item_id, propriedade_id) references public.estoque_itens(id, propriedade_id)
);

-- ───────────── agrícola ─────────────
create table public.cultivos (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id),
  area_id uuid, cultura text not null, variedade text, safra text not null,
  area_ha numeric(12,2) not null check (area_ha > 0),
  plantio date, colheita_prevista date,
  status text not null default 'planejado' check (status in ('planejado','em_andamento','colhido')),
  unidade text not null default 't', produtividade_meta numeric(12,2) check (produtividade_meta > 0),
  preco_meta numeric(14,2) check (preco_meta >= 0), observacoes text, unique (id, propriedade_id),
  check (colheita_prevista is null or plantio is null or colheita_prevista >= plantio),
  foreign key (area_id, propriedade_id) references public.areas(id, propriedade_id)
);
create table public.colheitas (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id),
  cultivo_id uuid not null, data date not null default current_date,
  quantidade numeric(14,3) not null check (quantidade > 0),
  destino text not null default 'venda' check (destino in ('venda','estoque','consumo')),
  preco numeric(14,4) check (preco >= 0), comprador text, item_id uuid, observacoes text,
  check (destino <> 'estoque' or item_id is not null),
  foreign key (cultivo_id, propriedade_id) references public.cultivos(id, propriedade_id),
  foreign key (item_id, propriedade_id) references public.estoque_itens(id, propriedade_id)
);
create table public.orcamentos (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id),
  nome text not null check (length(trim(nome)) >= 2), cultura text not null, safra text,
  area_ha numeric(12,2) not null check (area_ha > 0), unidade text not null default 't',
  produtividade numeric(12,2) check (produtividade >= 0), preco numeric(14,2) check (preco >= 0),
  cultivo_id uuid, itens jsonb not null default '[]' check (jsonb_typeof(itens) = 'array'), observacoes text,
  foreign key (cultivo_id, propriedade_id) references public.cultivos(id, propriedade_id)
);

-- ───────────── pecuária ─────────────
create table public.lotes (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id),
  nome text not null check (length(trim(nome)) between 1 and 120),
  atividade text not null check (atividade in ('leite','corte','ambas')),
  categoria text not null, em_lactacao boolean not null default false, area_id uuid,
  cabecas_iniciais int not null default 0 check (cabecas_iniciais >= 0),
  peso_inicial numeric(8,2) check (peso_inicial > 0), data_inicial date not null default current_date,
  observacoes text, cabecas int not null default 0, peso_medio numeric(8,2), unique (id, propriedade_id),
  foreign key (area_id, propriedade_id) references public.areas(id, propriedade_id)
);
create table public.rebanho_eventos (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id),
  lote_id uuid not null, data date not null default current_date,
  tipo text not null check (tipo in ('pesagem','nascimento','compra','venda','morte','transferencia','ajuste')),
  quantidade int not null default 0, peso_medio numeric(8,2) check (peso_medio > 0),
  valor_total numeric(14,2) check (valor_total >= 0), lote_destino_id uuid, contraparte text, observacoes text,
  check (tipo in ('pesagem','ajuste') or quantidade > 0),
  check (tipo <> 'pesagem' or peso_medio is not null),
  check ((tipo = 'transferencia') = (lote_destino_id is not null) and lote_destino_id is distinct from lote_id),
  foreign key (lote_id, propriedade_id) references public.lotes(id, propriedade_id),
  foreign key (lote_destino_id, propriedade_id) references public.lotes(id, propriedade_id)
);
create table public.producao_leite (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id),
  lote_id uuid, data date not null default current_date,
  litros numeric(12,2) not null check (litros > 0), descarte numeric(12,2) not null default 0 check (descarte >= 0),
  vacas int check (vacas > 0), observacoes text, check (descarte <= litros),
  foreign key (lote_id, propriedade_id) references public.lotes(id, propriedade_id)
);
create table public.leite_vendas (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id),
  data date not null, comprador text not null default 'Laticínio',
  litros numeric(12,2) not null check (litros > 0), preco_litro numeric(12,4) not null check (preco_litro > 0),
  vencimento date, observacoes text
);

-- ───────────── máquinas ─────────────
create table public.maquinas (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id),
  nome text not null check (length(trim(nome)) between 2 and 120), tipo text not null,
  marca text, modelo text, ano int check (ano between 1950 and 2100), identificacao text,
  valor numeric(14,2) check (valor >= 0), horimetro_inicial numeric(12,1) not null default 0 check (horimetro_inicial >= 0),
  revisao_horimetro numeric(12,1) check (revisao_horimetro > 0), revisao_data date,
  status text not null default 'ativa' check (status in ('ativa','em_manutencao','inativa')),
  observacoes text, horimetro numeric(12,1) not null default 0, unique (id, propriedade_id)
);
create table public.maquina_eventos (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id),
  maquina_id uuid not null, data date not null default current_date,
  tipo text not null check (tipo in ('abastecimento','manutencao','revisao','outro')),
  descricao text, horimetro numeric(12,1) check (horimetro >= 0), item_id uuid,
  quantidade numeric(14,3) check (quantidade > 0), custo_unitario numeric(14,4) check (custo_unitario >= 0),
  valor numeric(14,2) not null default 0 check (valor >= 0),
  atividade text not null default 'geral' check (atividade in ('leite','corte','ambas','agricola','geral')),
  fornecedor text, check (item_id is null or quantidade is not null),
  foreign key (maquina_id, propriedade_id) references public.maquinas(id, propriedade_id),
  foreign key (item_id, propriedade_id) references public.estoque_itens(id, propriedade_id)
);

-- ───────────── operações (aplicação agrícola e manejo do rebanho) ─────────────
create table public.operacoes (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id),
  modulo text not null check (modulo in ('agricola','leite','corte','ambas')),
  tipo text not null, data date not null default current_date, descricao text,
  cultivo_id uuid, area_id uuid, lote_id uuid, maquina_id uuid,
  area_ha numeric(12,2) check (area_ha > 0), cabecas int check (cabecas > 0),
  horas_maquina numeric(8,2) check (horas_maquina >= 0), responsavel text,
  custo_servico numeric(14,2) not null default 0 check (custo_servico >= 0), unique (id, propriedade_id),
  foreign key (cultivo_id, propriedade_id) references public.cultivos(id, propriedade_id),
  foreign key (area_id, propriedade_id) references public.areas(id, propriedade_id),
  foreign key (lote_id, propriedade_id) references public.lotes(id, propriedade_id),
  foreign key (maquina_id, propriedade_id) references public.maquinas(id, propriedade_id)
);
create table public.operacao_insumos (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id),
  operacao_id uuid not null, item_id uuid not null,
  quantidade numeric(14,3) not null check (quantidade > 0), custo_unitario numeric(14,4),
  foreign key (operacao_id, propriedade_id) references public.operacoes(id, propriedade_id),
  foreign key (item_id, propriedade_id) references public.estoque_itens(id, propriedade_id)
);

-- ───────────── financeiro ─────────────
create table public.lancamentos (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id),
  data date not null default current_date,
  tipo text not null check (tipo in ('receita','custo_variavel','custo_fixo')),
  categoria text not null, descricao text not null check (length(trim(descricao)) >= 2),
  atividade text not null default 'geral' check (atividade in ('leite','corte','ambas','agricola','geral')),
  rateio_leite numeric(5,2) check (rateio_leite between 0 and 100),
  quantidade numeric(14,3) check (quantidade > 0), unidade text,
  valor numeric(14,2) not null check (valor > 0),
  natureza text not null default 'operacional' check (natureza in ('operacional','gerencial','financeira')),
  afeta_resultado boolean not null default true, afeta_caixa boolean not null default true,
  vencimento date, pago_em date, pessoa text, area_id uuid, cultivo_id uuid, observacoes text,
  origem_tabela text, origem_id uuid,
  check (afeta_resultado or afeta_caixa), check ((origem_tabela is null) = (origem_id is null)),
  foreign key (area_id, propriedade_id) references public.areas(id, propriedade_id),
  foreign key (cultivo_id, propriedade_id) references public.cultivos(id, propriedade_id)
);

-- ───────────── tarefas, visitas e relatórios ─────────────
create table public.tarefas (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id),
  titulo text not null check (length(trim(titulo)) >= 2), descricao text, prazo date,
  prioridade text not null default 'media' check (prioridade in ('baixa','media','alta')),
  status text not null default 'pendente' check (status in ('pendente','em_andamento','concluida')),
  modulo text not null default 'Geral', responsavel text, concluida_em date
);
create table public.visitas (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id),
  data date not null default current_date, titulo text not null check (length(trim(titulo)) >= 2),
  participantes text, observacoes text, recomendacoes text
);
create table public.relatorios (
  id uuid primary key default gen_random_uuid(),
  propriedade_id uuid not null references public.propriedades(id),
  titulo text not null, de date not null, ate date not null, secoes text[] not null,
  conclusoes text, recomendacoes text, enviado_em timestamptz, check (ate >= de)
);

create table public.historico (
  id bigint generated always as identity primary key,
  tabela text not null, registro_id uuid not null, propriedade_id uuid,
  acao text not null, antes jsonb, depois jsonb, usuario_id uuid, em timestamptz not null default now()
);
create index on public.historico (registro_id, em desc);
create index on public.historico (propriedade_id, em desc);

-- colunas comuns
do $$ declare t text; begin
  foreach t in array array['produtores','propriedades','areas','estoque_itens','estoque_movimentos','cultivos','colheitas',
    'orcamentos','lotes','rebanho_eventos','producao_leite','leite_vendas','maquinas','maquina_eventos','operacoes',
    'operacao_insumos','lancamentos','tarefas','visitas','relatorios'] loop
    execute format('alter table public.%I add criado_em timestamptz not null default now(), add atualizado_em timestamptz not null default now(), add criado_por uuid default auth.uid(), add excluido_em timestamptz', t);
    if t not in ('produtores','propriedades') then
      execute format('create index on public.%I (propriedade_id)', t);
    end if;
  end loop;
end $$;

-- índices de chaves e contra duplicidade
create unique index produtor_documento_unico on public.produtores (documento) where excluido_em is null and documento is not null;
create unique index propriedade_nome_unico on public.propriedades (produtor_id, lower(trim(nome))) where excluido_em is null;
create unique index area_nome_unico on public.areas (propriedade_id, lower(trim(nome))) where excluido_em is null;
create unique index item_nome_unico on public.estoque_itens (propriedade_id, lower(trim(nome))) where excluido_em is null;
create unique index lote_nome_unico on public.lotes (propriedade_id, lower(trim(nome))) where excluido_em is null;
create unique index maquina_nome_unico on public.maquinas (propriedade_id, lower(trim(nome))) where excluido_em is null;
create unique index leite_dia_unico on public.producao_leite (propriedade_id, data, coalesce(lote_id, '00000000-0000-0000-0000-000000000000')) where excluido_em is null;
create unique index leite_venda_unica on public.leite_vendas (propriedade_id, data, lower(trim(comprador))) where excluido_em is null;
create unique index insumo_unico on public.operacao_insumos (operacao_id, item_id) where excluido_em is null;
create unique index movimento_origem_unica on public.estoque_movimentos (origem_tabela, origem_id) where origem_tabela is not null;
create unique index lancamento_origem_unica on public.lancamentos (origem_tabela, origem_id) where origem_tabela is not null;
create index on public.propriedades (produtor_id);
create index on public.permissoes (propriedade_id);
create index on public.estoque_movimentos (item_id);
create index on public.rebanho_eventos (lote_id);
create index on public.rebanho_eventos (lote_destino_id);
create index on public.maquina_eventos (maquina_id);
create index on public.colheitas (cultivo_id);
create index on public.lancamentos (propriedade_id, data);

-- ───────────── quem pode o quê ─────────────
create function public.eh_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.perfis where id = (select auth.uid()) and ativo and papel = 'admin') $$;
create function public.pode_ler(p uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select public.eh_admin() or exists (select 1 from public.permissoes x join public.perfis f on f.id = x.user_id
   where x.user_id = (select auth.uid()) and f.ativo and x.propriedade_id = p) $$;
create function public.pode_editar(p uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select public.eh_admin() or exists (select 1 from public.permissoes x join public.perfis f on f.id = x.user_id
   where x.user_id = (select auth.uid()) and f.ativo and f.papel <> 'leitura' and x.propriedade_id = p and x.nivel = 'edicao') $$;
create function public.pode_ler_produtor(p uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select public.eh_admin() or exists (select 1 from public.propriedades x where x.produtor_id = p and public.pode_ler(x.id)) $$;

do $$ declare t text; begin
  foreach t in array array['areas','estoque_itens','estoque_movimentos','cultivos','colheitas','orcamentos','lotes','rebanho_eventos',
    'producao_leite','leite_vendas','maquinas','maquina_eventos','operacoes','operacao_insumos','lancamentos','tarefas','visitas','relatorios'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy ler on public.%I for select to authenticated using (public.pode_ler(propriedade_id))', t);
    execute format('create policy criar on public.%I for insert to authenticated with check (public.pode_editar(propriedade_id))', t);
    execute format('create policy editar on public.%I for update to authenticated using (public.pode_editar(propriedade_id)) with check (public.pode_editar(propriedade_id))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
  end loop;
end $$;
create policy apagar on public.operacao_insumos for delete to authenticated using (public.pode_editar(propriedade_id));
grant delete on public.operacao_insumos to authenticated;

alter table public.perfis enable row level security;
alter table public.produtores enable row level security;
alter table public.propriedades enable row level security;
alter table public.permissoes enable row level security;
alter table public.historico enable row level security;
alter table privado.acessos_permitidos enable row level security;
revoke all on public.perfis, public.produtores, public.propriedades, public.permissoes, public.historico from anon, authenticated;
grant select, insert, update on public.produtores, public.propriedades to authenticated;
grant select on public.perfis, public.historico to authenticated;
grant update (nome, telefone, registro_profissional, papel, ativo, atualizado_em) on public.perfis to authenticated;
grant select, insert, update, delete on public.permissoes to authenticated;
create policy ler on public.perfis for select to authenticated using (id = (select auth.uid()) or public.eh_admin());
create policy editar on public.perfis for update to authenticated using (public.eh_admin()) with check (public.eh_admin());
create policy ler on public.produtores for select to authenticated using (public.pode_ler_produtor(id));
create policy criar on public.produtores for insert to authenticated with check (public.eh_admin());
create policy editar on public.produtores for update to authenticated using (public.eh_admin()) with check (public.eh_admin());
create policy ler on public.propriedades for select to authenticated using (public.pode_ler(id));
create policy criar on public.propriedades for insert to authenticated with check (public.eh_admin());
create policy editar on public.propriedades for update to authenticated using (public.eh_admin()) with check (public.eh_admin());
create policy ler on public.permissoes for select to authenticated using (user_id = (select auth.uid()) or public.eh_admin());
create policy criar on public.permissoes for insert to authenticated with check (public.eh_admin());
create policy editar on public.permissoes for update to authenticated using (public.eh_admin()) with check (public.eh_admin());
create policy apagar on public.permissoes for delete to authenticated using (public.eh_admin());
create policy ler on public.historico for select to authenticated using (public.eh_admin() or public.pode_ler(propriedade_id));

-- ───────────── histórico e data de alteração ─────────────
create function privado.ao_alterar() returns trigger language plpgsql set search_path = '' as $$
begin new.atualizado_em := now(); new.criado_em := old.criado_em; new.criado_por := old.criado_por; return new; end $$;

create function privado.registrar_historico() returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb; d jsonb; r jsonb; ac text;
  ignorar text[] := array['atualizado_em','saldo','custo_medio','cabecas','peso_medio','horimetro'];
begin
  if tg_op <> 'INSERT' then a := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then d := to_jsonb(new); end if;
  if tg_op = 'UPDATE' and (a - ignorar) = (d - ignorar)
     and tg_table_name in ('estoque_itens','lotes','maquinas') then return null; end if;
  if tg_op = 'UPDATE' and (a - 'atualizado_em') = (d - 'atualizado_em') then return null; end if;
  r := coalesce(d, a);
  ac := case when tg_op = 'INSERT' then 'criou' when tg_op = 'DELETE' then 'excluiu'
    when a->>'excluido_em' is null and d->>'excluido_em' is not null then 'excluiu'
    when a->>'excluido_em' is not null and d->>'excluido_em' is null then 'restaurou' else 'editou' end;
  insert into public.historico (tabela, registro_id, propriedade_id, acao, antes, depois, usuario_id)
  values (tg_table_name, (r->>'id')::uuid,
    case when tg_table_name = 'propriedades' then (r->>'id')::uuid else (r->>'propriedade_id')::uuid end, ac, a, d, auth.uid());
  return null;
end $$;

-- ───────────── lançamento gerado por outro módulo ─────────────
create function privado.sync_lancamento(p_tab text, p_id uuid, p_ativo boolean, p_prop uuid, p_data date, p_tipo text, p_cat text,
  p_desc text, p_ativ text, p_valor numeric, p_resultado boolean, p_caixa boolean, p_qtd numeric default null, p_un text default null,
  p_pessoa text default null, p_cultivo uuid default null, p_area uuid default null, p_venc date default null)
returns void language plpgsql set search_path = '' as $$
begin
  if not p_ativo or round(coalesce(p_valor,0),2) <= 0 then
    update public.lancamentos set excluido_em = now() where origem_tabela = p_tab and origem_id = p_id and excluido_em is null;
    return;
  end if;
  insert into public.lancamentos as l (propriedade_id, data, tipo, categoria, descricao, atividade, valor, afeta_resultado, afeta_caixa,
    quantidade, unidade, pessoa, cultivo_id, area_id, vencimento, origem_tabela, origem_id, natureza)
  values (p_prop, p_data, p_tipo, p_cat, p_desc, p_ativ, round(p_valor,2), p_resultado, p_caixa, p_qtd, p_un, p_pessoa, p_cultivo, p_area, p_venc, p_tab, p_id, 'operacional')
  on conflict (origem_tabela, origem_id) where origem_tabela is not null do update set
    data = excluded.data, tipo = excluded.tipo, categoria = excluded.categoria, descricao = excluded.descricao, atividade = excluded.atividade,
    valor = excluded.valor, quantidade = excluded.quantidade, unidade = excluded.unidade, pessoa = excluded.pessoa,
    cultivo_id = excluded.cultivo_id, area_id = excluded.area_id, vencimento = coalesce(excluded.vencimento, l.vencimento),
    afeta_resultado = excluded.afeta_resultado, afeta_caixa = excluded.afeta_caixa, excluido_em = null;
end $$;

create function privado.sync_movimento(p_tab text, p_id uuid, p_ativo boolean, p_prop uuid, p_item uuid, p_data date, p_tipo text,
  p_qtd numeric, p_custo numeric, p_ativ text, p_obs text) returns void language plpgsql set search_path = '' as $$
begin
  if not p_ativo or p_item is null then
    update public.estoque_movimentos set excluido_em = now() where origem_tabela = p_tab and origem_id = p_id and excluido_em is null;
    return;
  end if;
  insert into public.estoque_movimentos (propriedade_id, item_id, data, tipo, quantidade, custo_unitario, atividade, observacoes, origem_tabela, origem_id)
  values (p_prop, p_item, p_data, p_tipo, p_qtd, p_custo, p_ativ, p_obs, p_tab, p_id)
  on conflict (origem_tabela, origem_id) where origem_tabela is not null do update set
    item_id = excluded.item_id, data = excluded.data, tipo = excluded.tipo, quantidade = excluded.quantidade,
    custo_unitario = excluded.custo_unitario, atividade = excluded.atividade, observacoes = excluded.observacoes, excluido_em = null;
end $$;

-- registros automáticos só mudam pelo módulo de origem (pagamento e vencimento continuam livres)
create function privado.proteger_automatico() returns trigger language plpgsql set search_path = '' as $$
declare livres text[] := array['pago_em','vencimento','observacoes','atualizado_em','rateio_leite','natureza'];
begin
  if pg_trigger_depth() > 1 then return new; end if;
  if tg_op = 'INSERT' then
    if new.origem_tabela is not null then raise exception 'Registro automático não pode ser criado à mão.' using errcode = 'P0001'; end if;
  elsif new.origem_tabela is distinct from old.origem_tabela or new.origem_id is distinct from old.origem_id
     or (old.origem_tabela is not null and (to_jsonb(new) - livres) <> (to_jsonb(old) - livres)) then
    raise exception 'Este registro foi gerado por outro módulo. Altere ou exclua no módulo de origem.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger a_proteger before insert or update on public.lancamentos for each row execute function privado.proteger_automatico();
create trigger a_proteger before insert or update on public.estoque_movimentos for each row execute function privado.proteger_automatico();

-- ───────────── estoque: saldo e custo médio ─────────────
create function privado.recalcular_item(p_item uuid) returns void language plpgsql set search_path = '' as $$
declare it public.estoque_itens; m record; s numeric := 0; c numeric := 0;
begin
  select * into it from public.estoque_itens where id = p_item for update;
  if not found then return; end if;
  for m in select tipo, quantidade, custo_unitario from public.estoque_movimentos
    where item_id = p_item and excluido_em is null order by data, (tipo <> 'entrada'), criado_em, id loop
    if m.tipo = 'entrada' then
      if m.custo_unitario is not null then
        c := case when s <= 0 then m.custo_unitario else (s * c + m.quantidade * m.custo_unitario) / (s + m.quantidade) end;
      end if;
      s := s + m.quantidade;
    elsif m.tipo = 'saida' then s := s - m.quantidade;
    else s := s + m.quantidade; end if;
  end loop;
  if s < 0 then
    raise exception 'Estoque insuficiente de %: faltam % %.', it.nome, replace(trim_scale(-s)::text, '.', ','), it.unidade using errcode = 'P0001';
  end if;
  update public.estoque_itens set saldo = s, custo_medio = round(c, 4) where id = p_item and (saldo <> s or custo_medio <> round(c, 4));
end $$;

create function privado.antes_movimento() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.custo_unitario is null and new.tipo = 'saida' then
    select custo_medio into new.custo_unitario from public.estoque_itens where id = new.item_id;
  end if;
  return new;
end $$;
create function privado.depois_movimento() returns trigger language plpgsql set search_path = '' as $$
declare it public.estoque_itens;
begin
  perform privado.recalcular_item(new.item_id);
  if tg_op = 'UPDATE' and old.item_id <> new.item_id then perform privado.recalcular_item(old.item_id); end if;
  if new.origem_tabela is null then
    select * into it from public.estoque_itens where id = new.item_id;
    perform privado.sync_lancamento('estoque_movimentos', new.id, new.excluido_em is null and new.tipo <> 'ajuste', new.propriedade_id, new.data,
      'custo_variavel', case when new.tipo = 'entrada' then 'Compra de estoque' else it.categoria end,
      case when new.tipo = 'entrada' then 'Compra: ' else 'Saída de estoque: ' end || it.nome, new.atividade,
      new.quantidade * coalesce(new.custo_unitario, 0), new.tipo = 'saida', new.tipo = 'entrada', new.quantidade, it.unidade, new.fornecedor);
  end if;
  return null;
end $$;
create trigger b_antes before insert or update on public.estoque_movimentos for each row execute function privado.antes_movimento();
create trigger c_depois after insert or update on public.estoque_movimentos for each row execute function privado.depois_movimento();

-- saldo, cabeças e horímetro são sempre calculados
create function privado.proteger_calculados() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'estoque_itens' then
    if tg_op = 'INSERT' then new.saldo := 0; new.custo_medio := 0;
    elsif pg_trigger_depth() = 1 then new.saldo := old.saldo; new.custo_medio := old.custo_medio;
      if new.excluido_em is not null and old.excluido_em is null and old.saldo <> 0 then
        raise exception 'Este item ainda tem saldo. Zere o estoque antes de excluir.' using errcode = 'P0001'; end if;
    end if;
  elsif tg_table_name = 'lotes' then
    if tg_op = 'INSERT' then new.cabecas := new.cabecas_iniciais; new.peso_medio := new.peso_inicial;
    elsif pg_trigger_depth() = 1 then new.cabecas := old.cabecas; new.peso_medio := old.peso_medio; end if;
  else
    if tg_op = 'INSERT' then new.horimetro := new.horimetro_inicial;
    elsif pg_trigger_depth() = 1 then new.horimetro := old.horimetro; end if;
  end if;
  return new;
end $$;
create trigger a_calculados before insert or update on public.estoque_itens for each row execute function privado.proteger_calculados();
create trigger a_calculados before insert or update on public.lotes for each row execute function privado.proteger_calculados();
create trigger a_calculados before insert or update on public.maquinas for each row execute function privado.proteger_calculados();

-- ───────────── operações: insumo → estoque → financeiro ─────────────
create function privado.antes_consumo() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.item_id is not null and (tg_op = 'INSERT' or new.item_id is distinct from old.item_id or new.custo_unitario is null) then
    select custo_medio into new.custo_unitario from public.estoque_itens where id = new.item_id;
  elsif tg_op = 'UPDATE' and new.item_id is not null then new.custo_unitario := old.custo_unitario;
  end if;
  if tg_table_name = 'maquina_eventos' and new.item_id is not null then new.valor := round(new.quantidade * new.custo_unitario, 2); end if;
  return new;
end $$;
create function privado.depois_insumo() returns trigger language plpgsql set search_path = '' as $$
declare r public.operacao_insumos; o public.operacoes; it public.estoque_itens; vivo boolean; rotulo text;
begin
  r := case when tg_op = 'DELETE' then old else new end;
  select * into o from public.operacoes where id = r.operacao_id;
  select * into it from public.estoque_itens where id = r.item_id;
  vivo := tg_op <> 'DELETE' and r.excluido_em is null and o.excluido_em is null;
  rotulo := o.tipo || ': ' || it.nome;
  perform privado.sync_movimento('operacao_insumos', r.id, vivo, r.propriedade_id, r.item_id, o.data, 'saida', r.quantidade, r.custo_unitario, o.modulo, rotulo);
  perform privado.sync_lancamento('operacao_insumos', r.id, vivo, r.propriedade_id, o.data, 'custo_variavel', it.categoria, rotulo, o.modulo,
    r.quantidade * r.custo_unitario, true, false, r.quantidade, it.unidade, null, o.cultivo_id, o.area_id);
  return null;
end $$;
create function privado.depois_operacao() returns trigger language plpgsql set search_path = '' as $$
begin
  perform privado.sync_lancamento('operacoes', new.id, new.excluido_em is null, new.propriedade_id, new.data, 'custo_variavel', 'Serviços e mão de obra',
    new.tipo || ': serviço', new.modulo, new.custo_servico, true, true, null, null, new.responsavel, new.cultivo_id, new.area_id);
  if tg_op = 'UPDATE' then update public.operacao_insumos set atualizado_em = clock_timestamp() where operacao_id = new.id; end if;
  return null;
end $$;
create trigger b_antes before insert or update on public.operacao_insumos for each row execute function privado.antes_consumo();
create trigger c_depois after insert or update or delete on public.operacao_insumos for each row execute function privado.depois_insumo();
create trigger c_depois after insert or update on public.operacoes for each row execute function privado.depois_operacao();

-- grava operação e insumos numa só transação; reenviar o mesmo id atualiza, não duplica
create function public.salvar_operacao(p jsonb, p_insumos jsonb) returns uuid language plpgsql security invoker set search_path = '' as $$
declare o public.operacoes; v_id uuid := (p->>'id')::uuid;
begin
  o := jsonb_populate_record(null::public.operacoes, p);
  if (select count(*) <> count(distinct x->>'item_id') from jsonb_array_elements(p_insumos) x) then
    raise exception 'O mesmo insumo aparece mais de uma vez.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.operacoes where id = v_id) then
    delete from public.operacao_insumos i where i.operacao_id = v_id
      and not exists (select 1 from jsonb_array_elements(p_insumos) x where (x->>'item_id')::uuid = i.item_id);
    update public.operacoes set modulo = o.modulo, tipo = o.tipo, data = o.data, descricao = o.descricao, cultivo_id = o.cultivo_id, area_id = o.area_id,
      lote_id = o.lote_id, maquina_id = o.maquina_id, area_ha = o.area_ha, cabecas = o.cabecas, horas_maquina = o.horas_maquina,
      responsavel = o.responsavel, custo_servico = coalesce(o.custo_servico, 0) where id = v_id;
  else
    insert into public.operacoes (id, propriedade_id, modulo, tipo, data, descricao, cultivo_id, area_id, lote_id, maquina_id, area_ha, cabecas, horas_maquina, responsavel, custo_servico)
    values (v_id, o.propriedade_id, o.modulo, o.tipo, o.data, o.descricao, o.cultivo_id, o.area_id, o.lote_id, o.maquina_id, o.area_ha, o.cabecas, o.horas_maquina, o.responsavel, coalesce(o.custo_servico, 0));
  end if;
  update public.operacao_insumos i set quantidade = (x->>'quantidade')::numeric from jsonb_array_elements(p_insumos) x
    where i.operacao_id = v_id and i.item_id = (x->>'item_id')::uuid and i.quantidade <> (x->>'quantidade')::numeric;
  insert into public.operacao_insumos (propriedade_id, operacao_id, item_id, quantidade)
    select o.propriedade_id, v_id, (x->>'item_id')::uuid, (x->>'quantidade')::numeric from jsonb_array_elements(p_insumos) x
    where not exists (select 1 from public.operacao_insumos i where i.operacao_id = v_id and i.item_id = (x->>'item_id')::uuid);
  return v_id;
end $$;

-- ───────────── máquinas ─────────────
create function privado.recalcular_maquina(p uuid) returns void language sql set search_path = '' as $$
  update public.maquinas m set horimetro = greatest(m.horimetro_inicial, coalesce((select max(horimetro) from public.maquina_eventos e where e.maquina_id = m.id and e.excluido_em is null), 0)) where id = p $$;
create function privado.depois_maquina() returns trigger language plpgsql set search_path = '' as $$
declare m public.maquinas; it public.estoque_itens; rotulo text; vivo boolean := new.excluido_em is null;
begin
  perform privado.recalcular_maquina(new.maquina_id);
  if tg_op = 'UPDATE' and old.maquina_id <> new.maquina_id then perform privado.recalcular_maquina(old.maquina_id); end if;
  select * into m from public.maquinas where id = new.maquina_id;
  select * into it from public.estoque_itens where id = new.item_id;
  rotulo := case new.tipo when 'abastecimento' then 'Abastecimento' when 'manutencao' then 'Manutenção' when 'revisao' then 'Revisão' else 'Despesa' end || ': ' || m.nome;
  perform privado.sync_movimento('maquina_eventos', new.id, vivo and new.item_id is not null, new.propriedade_id, new.item_id, new.data, 'saida', new.quantidade, new.custo_unitario, new.atividade, rotulo);
  perform privado.sync_lancamento('maquina_eventos', new.id, vivo, new.propriedade_id, new.data, 'custo_variavel',
    case when new.tipo = 'abastecimento' then 'Combustível e lubrificantes' else 'Manutenção de máquinas' end, rotulo, new.atividade, new.valor,
    true, new.item_id is null, new.quantidade, it.unidade, new.fornecedor);
  return null;
end $$;
create trigger b_antes before insert or update on public.maquina_eventos for each row execute function privado.antes_consumo();
create trigger c_depois after insert or update on public.maquina_eventos for each row execute function privado.depois_maquina();
create function privado.maquina_inicial() returns trigger language plpgsql set search_path = '' as $$
begin perform privado.recalcular_maquina(new.id); return null; end $$;
create trigger c_inicial after update of horimetro_inicial on public.maquinas for each row execute function privado.maquina_inicial();

-- ───────────── rebanho ─────────────
create function privado.recalcular_lote(p uuid) returns void language plpgsql set search_path = '' as $$
declare l public.lotes; n int; pz numeric;
begin
  select * into l from public.lotes where id = p for update;
  if not found then return; end if;
  select l.cabecas_iniciais + coalesce(sum(case
      when tipo in ('nascimento','compra') then quantidade when tipo in ('venda','morte') then -quantidade
      when tipo = 'ajuste' then quantidade when tipo = 'transferencia' then case when lote_id = p then -quantidade else quantidade end else 0 end), 0)
    into n from public.rebanho_eventos where excluido_em is null and (lote_id = p or lote_destino_id = p);
  if n < 0 then raise exception 'O lote % não tem animais suficientes para este registro.', l.nome using errcode = 'P0001'; end if;
  select e.peso_medio into pz from public.rebanho_eventos e where e.lote_id = p and e.tipo = 'pesagem' and e.excluido_em is null order by e.data desc, e.criado_em desc limit 1;
  update public.lotes set cabecas = n, peso_medio = coalesce(pz, l.peso_inicial) where id = p;
end $$;
create function privado.depois_rebanho() returns trigger language plpgsql set search_path = '' as $$
declare l public.lotes; x uuid;
begin
  for x in select distinct u from unnest(array[new.lote_id, new.lote_destino_id] || case when tg_op = 'UPDATE' then array[old.lote_id, old.lote_destino_id] else '{}'::uuid[] end) u where u is not null order by u loop
    perform privado.recalcular_lote(x); end loop;
  select * into l from public.lotes where id = new.lote_id;
  perform privado.sync_lancamento('rebanho_eventos', new.id, new.excluido_em is null and new.tipo in ('compra','venda'), new.propriedade_id, new.data,
    case when new.tipo = 'venda' then 'receita' else 'custo_variavel' end, case when new.tipo = 'venda' then 'Venda de animais' else 'Compra de animais' end,
    case when new.tipo = 'venda' then 'Venda: ' else 'Compra: ' end || l.nome, l.atividade, new.valor_total, true, true, new.quantidade, 'cab', new.contraparte);
  return null;
end $$;
create trigger c_depois after insert or update on public.rebanho_eventos for each row execute function privado.depois_rebanho();
create function privado.lote_inicial() returns trigger language plpgsql set search_path = '' as $$
begin perform privado.recalcular_lote(new.id); return null; end $$;
create trigger c_inicial after update of cabecas_iniciais, peso_inicial on public.lotes for each row execute function privado.lote_inicial();

create function privado.depois_leite() returns trigger language plpgsql set search_path = '' as $$
begin
  perform privado.sync_lancamento('leite_vendas', new.id, new.excluido_em is null, new.propriedade_id, new.data, 'receita', 'Leite', 'Venda de leite: ' || new.comprador,
    'leite', new.litros * new.preco_litro, true, true, new.litros, 'L', new.comprador, null, null, new.vencimento);
  return null;
end $$;
create trigger c_depois after insert or update on public.leite_vendas for each row execute function privado.depois_leite();

create function privado.depois_colheita() returns trigger language plpgsql set search_path = '' as $$
declare c public.cultivos; vivo boolean := new.excluido_em is null;
begin
  select * into c from public.cultivos where id = new.cultivo_id;
  perform privado.sync_lancamento('colheitas', new.id, vivo and new.destino = 'venda', new.propriedade_id, new.data, 'receita', 'Venda da produção',
    'Venda: ' || c.cultura || ' ' || c.safra, 'agricola', new.quantidade * coalesce(new.preco, 0), true, true, new.quantidade, c.unidade, new.comprador, c.id, c.area_id);
  perform privado.sync_movimento('colheitas', new.id, vivo and new.destino = 'estoque', new.propriedade_id, new.item_id, new.data, 'entrada',
    new.quantidade, new.preco, 'agricola', 'Colheita: ' || c.cultura || ' ' || c.safra);
  return null;
end $$;
create trigger c_depois after insert or update on public.colheitas for each row execute function privado.depois_colheita();

-- ───────────── exclusão segura ─────────────
create function privado.antes_excluir() returns trigger language plpgsql set search_path = '' as $$
declare n int; oque text;
begin
  if new.excluido_em is null or old.excluido_em is not null then return new; end if;
  if tg_table_name = 'produtores' then select count(*) into n from public.propriedades where produtor_id = old.id and excluido_em is null; oque := 'fazendas ativas';
  elsif tg_table_name = 'areas' then select (select count(*) from public.cultivos where area_id = old.id and excluido_em is null) + (select count(*) from public.lotes where area_id = old.id and excluido_em is null) into n; oque := 'cultivos ou lotes ativos';
  elsif tg_table_name = 'cultivos' then select (select count(*) from public.operacoes where cultivo_id = old.id and excluido_em is null) + (select count(*) from public.colheitas where cultivo_id = old.id and excluido_em is null) into n; oque := 'operações ou colheitas';
  elsif tg_table_name = 'lotes' then n := old.cabecas; oque := 'animais';
  else return new; end if;
  if n > 0 then raise exception 'Não é possível excluir: ainda há % % neste cadastro.', n, oque using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger b_excluir before update of excluido_em on public.produtores for each row execute function privado.antes_excluir();
create trigger b_excluir before update of excluido_em on public.areas for each row execute function privado.antes_excluir();
create trigger b_excluir before update of excluido_em on public.cultivos for each row execute function privado.antes_excluir();
create trigger b_excluir before update of excluido_em on public.lotes for each row execute function privado.antes_excluir();

do $$ declare t text; begin
  foreach t in array array['produtores','propriedades','areas','estoque_itens','estoque_movimentos','cultivos','colheitas','orcamentos','lotes','rebanho_eventos',
    'producao_leite','leite_vendas','maquinas','maquina_eventos','operacoes','operacao_insumos','lancamentos','tarefas','visitas','relatorios'] loop
    execute format('create trigger d_alterar before update on public.%I for each row execute function privado.ao_alterar()', t);
    execute format('create trigger z_historico after insert or update or delete on public.%I for each row execute function privado.registrar_historico()', t);
  end loop;
end $$;

-- ───────────── entrada de usuários: só e-mails autorizados ─────────────
create function privado.novo_codigo(p_email text, p_papel text) returns text language plpgsql security definer set search_path = '' as $$
declare c text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
begin
  insert into privado.acessos_permitidos as a (email, papel, codigo_hash, codigo_expira) values (lower(trim(p_email)), p_papel, sha256(convert_to(c, 'UTF8')), now() + interval '7 days')
  on conflict (email) do update set papel = excluded.papel, codigo_hash = excluded.codigo_hash, codigo_expira = excluded.codigo_expira, tentativas = 0, aberto_ate = null;
  return substr(c,1,4) || '-' || substr(c,5,4) || '-' || substr(c,9,4);
end $$;
create function public.autorizar_usuario(p_email text, p_papel text) returns text language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_admin() then raise exception 'Só o administrador autoriza acessos.' using errcode = '42501'; end if;
  if p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'E-mail inválido.' using errcode = 'P0001'; end if;
  return privado.novo_codigo(p_email, p_papel);
end $$;
create function public.consumir_codigo(p_email text, p_codigo text) returns boolean language plpgsql security definer set search_path = '' as $$
declare a privado.acessos_permitidos;
begin
  select * into a from privado.acessos_permitidos where email = lower(trim(p_email)) for update;
  if not found or a.codigo_hash is null or a.codigo_expira < now() or a.tentativas >= 10 then return false; end if;
  if a.codigo_hash <> sha256(convert_to(upper(regexp_replace(p_codigo, '[^A-Za-z0-9]', '', 'g')), 'UTF8')) then
    update privado.acessos_permitidos set tentativas = tentativas + 1 where email = a.email; return false; end if;
  update privado.acessos_permitidos set codigo_hash = null, aberto_ate = now() + interval '2 minutes' where email = a.email;
  return true;
end $$;
create function privado.antes_usuario() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from privado.acessos_permitidos where email = lower(new.email) and aberto_ate > now()) then
    raise exception 'Cadastro fechado: e-mail não autorizado.'; end if;
  return new;
end $$;
create function privado.depois_usuario() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfis (id, email, nome, papel)
  select new.id, lower(new.email), coalesce(nullif(trim(new.raw_user_meta_data->>'nome'), ''), split_part(new.email, '@', 1)), papel
  from privado.acessos_permitidos where email = lower(new.email);
  update privado.acessos_permitidos set aberto_ate = null where email = lower(new.email);
  return null;
end $$;
create trigger vagro_antes before insert on auth.users for each row execute function privado.antes_usuario();
create trigger vagro_depois after insert on auth.users for each row execute function privado.depois_usuario();
create function privado.proteger_admin() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.id = auth.uid() and (not new.ativo or new.papel <> old.papel) then raise exception 'Você não pode remover o seu próprio acesso.' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger a_proteger before update on public.perfis for each row execute function privado.proteger_admin();

-- as funções internas rodam por gatilho: o usuário precisa enxergar o esquema, sem acesso à tabela de códigos
grant usage on schema privado to authenticated;
revoke execute on all functions in schema privado from public, anon, authenticated;
grant execute on function privado.sync_lancamento, privado.sync_movimento, privado.recalcular_item, privado.recalcular_lote, privado.recalcular_maquina to authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.eh_admin, public.pode_ler, public.pode_editar, public.pode_ler_produtor, public.salvar_operacao, public.autorizar_usuario to authenticated;
grant execute on function public.consumir_codigo to service_role;
grant usage on schema public to service_role;
grant select on public.perfis to service_role;
