-- Dados de demonstração, usados só na prévia. O sistema real começa vazio.
do $$
declare p uuid; f uuid; a1 uuid; a2 uuid; a3 uuid; a4 uuid; a5 uuid; a6 uuid; v uuid; n uuid; g uuid; b uuid; mi uuid; ur uuid; ra uuid; va uuid; di uuid; gl uuid; tr uuid; h date := current_date; m date; i int; d date; dx date;
begin
  insert into produtores(nome,telefone,cidade,uf) values ('João Silva (exemplo)','38999990000','Morada Nova de Minas','MG') returning id into p;
  insert into propriedades(produtor_id,nome,municipio,uf,area_total,area_pastagem,atividades,rateio_leite,meta_margem,meta_custo_litro) values (p,'Fazenda Boa Esperança','Morada Nova de Minas','MG',180,120,'{leite,corte,agricola}',75,30,1.7) returning id into f;
  insert into areas(propriedade_id,nome,uso,area_ha,cobertura) values (f,'Piquete Manga','Pastagem',40,'Mombaça') returning id into a1;
  insert into areas(propriedade_id,nome,uso,area_ha,cobertura) values (f,'Piquete Capim','Pastagem',35,'Braquiária') returning id into a2;
  insert into areas(propriedade_id,nome,uso,area_ha,cobertura) values (f,'Piquete Recria','Recria',25,'Tifton') returning id into a3;
  insert into areas(propriedade_id,nome,uso,area_ha) values (f,'Talhão do Rio','Silagem',30) returning id into a4;
  insert into areas(propriedade_id,nome,uso,area_ha) values (f,'Curral e sede','Instalações',8) returning id into a5;
  insert into areas(propriedade_id,nome,uso,area_ha) values (f,'Reserva legal','Reserva',36) returning id into a6;
  insert into lotes(propriedade_id,nome,atividade,categoria,em_lactacao,area_id,cabecas_iniciais,peso_inicial,data_inicial) values (f,'Vacas em lactação','leite','Vacas em lactação',true,a1,28,520,h-150) returning id into v;
  insert into lotes(propriedade_id,nome,atividade,categoria,area_id,cabecas_iniciais,peso_inicial,data_inicial) values (f,'Novilhas','ambas','Novilhas',a3,24,280,h-150) returning id into n;
  insert into lotes(propriedade_id,nome,atividade,categoria,area_id,cabecas_iniciais,peso_inicial,data_inicial) values (f,'Garrotes','corte','Garrotes',a2,36,310,h-90) returning id into g;
  insert into lotes(propriedade_id,nome,atividade,categoria,area_id,cabecas_iniciais,peso_inicial,data_inicial) values (f,'Bezerras','leite','Bezerras',a5,10,90,h-60) returning id into b;
  insert into rebanho_eventos(propriedade_id,lote_id,data,tipo,peso_medio) values (f,g,h-45,'pesagem',341),(f,g,h-2,'pesagem',374),(f,n,h-3,'pesagem',352);
  insert into cultivos(propriedade_id,area_id,cultura,safra,area_ha,plantio,colheita_prevista,status,unidade,produtividade_meta,preco_meta) values (f,a4,'Milho silagem','2026/27',30,h-52,h+55,'em_andamento','t',45,320) returning id into mi;
  insert into estoque_itens(propriedade_id,nome,categoria,unidade,estoque_minimo) values (f,'Ureia','Fertilizantes e corretivos','kg',1500) returning id into ur;
  insert into estoque_itens(propriedade_id,nome,categoria,unidade,estoque_minimo) values (f,'Ração 22% proteína','Alimentação','kg',1000) returning id into ra;
  insert into estoque_itens(propriedade_id,nome,categoria,unidade,estoque_minimo,validade) values (f,'Vacina clostridiose','Sanidade','dose',20,h+20) returning id into va;
  insert into estoque_itens(propriedade_id,nome,categoria,unidade,estoque_minimo) values (f,'Diesel S10','Combustível e lubrificantes','L',300) returning id into di;
  insert into estoque_itens(propriedade_id,nome,categoria,unidade,estoque_minimo) values (f,'Glifosato','Defensivos','L',40) returning id into gl;
  insert into estoque_movimentos(propriedade_id,item_id,data,tipo,quantidade,custo_unitario,fornecedor) values (f,ur,h-60,'entrada',6000,2.9,'Cooperativa'),(f,ra,h-175,'entrada',20000,1.95,'Cooperativa'),(f,va,h-60,'entrada',120,3.2,'Agropecuária'),(f,di,h-170,'entrada',2000,6.05,'Posto'),(f,gl,h-60,'entrada',140,31,'Cooperativa');
  insert into maquinas(propriedade_id,nome,tipo,marca,modelo,ano,valor,horimetro_inicial,revisao_horimetro) values (f,'Trator 75 cv','Trator','Marca','Modelo',2019,145000,3180,3300) returning id into tr;
  for i in 0..5 loop
    m := (date_trunc('month',h) - make_interval(months => 5-i))::date; d := least((m + interval '1 month - 1 day')::date, h); dx := least(m+9, h);
    insert into lancamentos(propriedade_id,data,tipo,categoria,descricao,atividade,valor,pago_em,afeta_caixa,natureza) values
      (f,dx,'custo_fixo','Mão de obra','Salários e encargos da equipe fixa','ambas',7000+i*40,dx,true,'operacional'),(f,dx,'custo_fixo','Energia e combustível','Energia do resfriador','leite',1350+i*30,dx,true,'operacional'),(f,dx,'custo_fixo','Depreciação','Depreciação de máquinas e benfeitorias','geral',1500,null,false,'gerencial');
    insert into leite_vendas(propriedade_id,data,comprador,litros,preco_litro,vencimento) values (f,d,'Laticínio',9200+i*120,2.36+i*0.024,d+15);
    perform salvar_operacao(jsonb_build_object('id',gen_random_uuid(),'propriedade_id',f,'modulo','leite','tipo','Alimentação','data',dx,'lote_id',v,'cabecas',28),jsonb_build_array(jsonb_build_object('item_id',ra,'quantidade',2850+i*20)));
    insert into maquina_eventos(propriedade_id,maquina_id,data,tipo,item_id,quantidade,horimetro,atividade) values (f,tr,dx,'abastecimento',di,170+i*8,3195+i*16,'geral');
    if i in (1,3,5) then insert into rebanho_eventos(propriedade_id,lote_id,data,tipo,quantidade,valor_total,contraparte) values (f,n,dx,'venda',3,8400+i*150,'Leilão regional'); end if;
  end loop;
  update lancamentos set pago_em = data + 15 where categoria = 'Leite' and data + 15 <= h; update lancamentos set pago_em = data where categoria in ('Compra de estoque','Venda de animais');
  perform salvar_operacao(jsonb_build_object('id',gen_random_uuid(),'propriedade_id',f,'modulo','agricola','tipo','Pulverização','data',h-50,'cultivo_id',mi,'area_id',a4,'area_ha',30,'maquina_id',tr,'horas_maquina',9,'custo_servico',900,'responsavel','Equipe própria'),jsonb_build_array(jsonb_build_object('item_id',gl,'quantidade',90)));
  perform salvar_operacao(jsonb_build_object('id',gen_random_uuid(),'propriedade_id',f,'modulo','agricola','tipo','Adubação','data',h-20,'cultivo_id',mi,'area_id',a4,'area_ha',30,'maquina_id',tr,'horas_maquina',8,'custo_servico',750),jsonb_build_array(jsonb_build_object('item_id',ur,'quantidade',4800)));
  perform salvar_operacao(jsonb_build_object('id',gen_random_uuid(),'propriedade_id',f,'modulo','corte','tipo','Vacinação','data',h-12,'lote_id',g,'cabecas',36),jsonb_build_array(jsonb_build_object('item_id',va,'quantidade',36)));
  for i in 0..34 loop insert into producao_leite(propriedade_id,data,litros,vacas) values (f,h-i,round((322+14*sin(i/3.0)-i*0.4)::numeric,0),28); end loop;
  insert into tarefas(propriedade_id,titulo,prazo,prioridade,modulo,responsavel) values (f,'Repor ureia para a segunda cobertura',h+4,'alta','Estoque','João'),(f,'Diagnóstico de gestação das novilhas',h-1,'alta','Corte','Veterinário'),(f,'Revisar cerca do Piquete Capim',h+9,'media','Geral','Equipe'),(f,'Cotar preço da silagem na região',null,'baixa','Agrícola',null);
  insert into visitas(propriedade_id,data,titulo,participantes,observacoes,recomendacoes) values (f,h-10,'Visita técnica de acompanhamento','João e equipe','Milho uniforme, com bom estande. Pastagem do Piquete Capim rebaixada.','Reduzir a lotação do Piquete Capim por 30 dias. Pesar os garrotes a cada 45 dias.');
end $$;
