import { PGlite } from '@electric-sql/pglite'
import fs from 'fs'
const db = new PGlite(); let ok = 0, falhas = 0
const le = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8')
await db.exec(le('./auth-local.sql')); await db.exec(le('../supabase/migrations/001_vagro.sql')); await db.exec(le('../supabase/migrations/002_copia_semanal.sql'))
const q = async (s, p) => (await db.query(s, p)).rows
const um = async (s, p) => (await q(s, p))[0]
const eq = (n, a, b) => { if (String(a) === String(b)) ok++; else { falhas++; console.log('FALHOU', n, '→', a, 'esperado', b) } }
const erro = async (n, f, re) => { try { await f(); falhas++; console.log('FALHOU', n, '→ deveria recusar') } catch (e) { if (re.test(e.message)) ok++; else { falhas++; console.log('FALHOU', n, '→', e.message) } } }
const como = async id => { await db.exec(`reset role; select set_config('request.jwt.sub','${id ?? ''}',false); set role ${id ? 'authenticated' : 'anon'}`) }
const raiz = () => db.exec('reset role')
// acesso
await erro('cadastro fechado', () => q(`insert into auth.users(email) values ('intruso@x.com')`), /Cadastro fechado/)
const cod = (await um(`select privado.novo_codigo('consultor@exemplo.com','admin') c`)).c
await erro('sem código não abre', () => q(`insert into auth.users(email) values ('consultor@exemplo.com')`), /Cadastro fechado/)
eq('código errado', (await um(`select public.consumir_codigo('consultor@exemplo.com','AAAA') r`)).r, false)
eq('código certo', (await um(`select public.consumir_codigo('consultoR@exemplo.com',$1) r`, [cod.toLowerCase()])).r, true)
eq('código não reusa', (await um(`select public.consumir_codigo('consultor@exemplo.com',$1) r`, [cod])).r, false)
const vini = (await um(`insert into auth.users(email) values ('consultor@exemplo.com') returning id`)).id
eq('perfil admin', (await um(`select papel from perfis where id=$1`, [vini])).papel, 'admin')
await como(null); await erro('anônimo não lê', () => q('select * from produtores'), /permission denied/)
await erro('anônimo não consome código', () => q(`select public.consumir_codigo('a','b')`), /permission denied/)
await como(vini); await erro('códigos escondidos', () => q('select * from privado.acessos_permitidos'), /permission denied/)
await erro('novo_codigo escondido', () => q(`select privado.novo_codigo('a@b.co','admin')`), /permission denied/)
// cadastros
const prod = (await um(`insert into produtores(nome,documento) values ('Produtor Teste','12345678901') returning id`)).id
await erro('documento repetido', () => q(`insert into produtores(nome,documento) values ('Outro','12345678901')`), /produtor_documento_unico/)
const f1 = (await um(`insert into propriedades(produtor_id,nome,area_total) values ($1,'Fazenda A',100) returning id`, [prod])).id
const f2 = (await um(`insert into propriedades(produtor_id,nome,area_total) values ($1,'Fazenda B',50) returning id`, [prod])).id
await erro('pasto maior que a fazenda', () => q(`insert into propriedades(produtor_id,nome,area_total,area_pastagem) values ($1,'C',10,20)`, [prod]), /check/)
await erro('produtor com fazenda', () => q(`update produtores set excluido_em=now() where id=$1`, [prod]), /fazendas ativas/)
// estoque
const it = (await um(`insert into estoque_itens(propriedade_id,nome,categoria,unidade,saldo) values ($1,'Ureia','Fertilizantes e corretivos','kg',999) returning *`, [f1]))
eq('saldo não é digitado', it.saldo, '0.000')
const compra = (await um(`insert into estoque_movimentos(propriedade_id,item_id,tipo,quantidade,custo_unitario) values ($1,$2,'entrada',100,2) returning id`, [f1, it.id])).id
await q(`insert into estoque_movimentos(propriedade_id,item_id,tipo,quantidade,custo_unitario) values ($1,$2,'entrada',100,4)`, [f1, it.id])
const item = () => um('select saldo::float s, custo_medio::float c from estoque_itens where id=$1', [it.id])
eq('saldo', (await item()).s, 200); eq('custo médio', (await item()).c, 3)
const res = () => um(`select coalesce(sum(valor) filter (where afeta_resultado and tipo<>'receita'),0)::float custo, coalesce(sum(valor) filter (where afeta_caixa and tipo<>'receita'),0)::float caixa, coalesce(sum(valor) filter (where tipo='receita'),0)::float rec, count(*)::int n from lancamentos where propriedade_id=$1 and excluido_em is null`, [f1])
eq('compra sai do caixa', (await res()).caixa, 600); eq('compra não é custo ainda', (await res()).custo, 0)
// operação integrada
const cult = (await um(`insert into cultivos(propriedade_id,cultura,safra,area_ha) values ($1,'Milho','2026/27',10) returning id`, [f1])).id
const op = crypto.randomUUID(), salvar = (ins, extra = {}) => q('select salvar_operacao($1,$2)', [{ id: op, propriedade_id: f1, modulo: 'agricola', tipo: 'Adubação', data: '2026-12-10', cultivo_id: cult, custo_servico: 50, ...extra }, ins])
await salvar([{ item_id: it.id, quantidade: 50 }]); eq('baixa', (await item()).s, 150); eq('custo da aplicação', (await res()).custo, 200); eq('caixa só serviço', (await res()).caixa, 650)
await salvar([{ item_id: it.id, quantidade: 50 }]); eq('reenvio não duplica', (await item()).s, 150); eq('reenvio não duplica custo', (await res()).custo, 200)
await salvar([{ item_id: it.id, quantidade: 80 }]); eq('edição ajusta estoque', (await item()).s, 120); eq('edição ajusta custo', (await res()).custo, 290)
await erro('estoque insuficiente', () => salvar([{ item_id: it.id, quantidade: 500 }]), /Estoque insuficiente de Ureia: faltam 300 kg/)
eq('falha não deixa resto', (await item()).s, 120)
await erro('insumo repetido', () => salvar([{ item_id: it.id, quantidade: 1 }, { item_id: it.id, quantidade: 1 }]), /mais de uma vez/)
await q('update operacoes set excluido_em=now() where id=$1', [op]); eq('excluir devolve estoque', (await item()).s, 200); eq('excluir tira custo', (await res()).custo, 0)
await q('update operacoes set excluido_em=null where id=$1', [op]); eq('restaurar baixa de novo', (await item()).s, 120); eq('restaurar volta custo', (await res()).custo, 290)
await salvar([]); eq('tirar insumo devolve', (await item()).s, 200); eq('só serviço', (await res()).custo, 50)
await salvar([{ item_id: it.id, quantidade: 80 }])
await erro('lançamento automático protegido', () => q(`update lancamentos set valor=1 where origem_tabela='operacao_insumos' and excluido_em is null`), /outro módulo/)
await q(`update lancamentos set pago_em=current_date where origem_tabela='operacoes'`); ok++
await erro('lançamento automático forjado', () => q(`insert into lancamentos(propriedade_id,tipo,categoria,descricao,valor,origem_tabela,origem_id) values ($1,'receita','x','xx',1,'operacoes',gen_random_uuid())`, [f1]), /à mão/)
await erro('compra já usada', () => q('update estoque_movimentos set excluido_em=now() where propriedade_id=$1 and origem_tabela is null', [f1]), /insuficiente/)
await erro('item com saldo', () => q('update estoque_itens set excluido_em=now() where id=$1', [it.id]), /ainda tem saldo/)
await erro('insumo de outra fazenda', () => q(`insert into estoque_movimentos(propriedade_id,item_id,tipo,quantidade) values ($1,$2,'entrada',1)`, [f2, it.id]), /foreign key/)
// colheita e leite
await q(`insert into colheitas(propriedade_id,cultivo_id,quantidade,preco) values ($1,$2,10,100)`, [f1, cult]); eq('receita da colheita', (await res()).rec, 1000)
await q(`insert into leite_vendas(propriedade_id,data,litros,preco_litro) values ($1,'2026-12-31',9800,2.48)`, [f1]); eq('receita do leite', (await res()).rec, 25304)
await erro('fechamento repetido', () => q(`insert into leite_vendas(propriedade_id,data,litros,preco_litro) values ($1,'2026-12-31',9800,2.48)`, [f1]), /leite_venda_unica/)
await q(`insert into producao_leite(propriedade_id,data,litros) values ($1,'2026-12-01',300)`, [f1])
await erro('ordenha repetida', () => q(`insert into producao_leite(propriedade_id,data,litros) values ($1,'2026-12-01',300)`, [f1]), /leite_dia_unico/)
// rebanho
const lt = async (n, c) => (await um(`insert into lotes(propriedade_id,nome,atividade,categoria,cabecas_iniciais,peso_inicial) values ($1,$2,'corte','Garrotes',$3,300) returning id`, [f1, n, c])).id
const l1 = await lt('Lote 1', 20), l2 = await lt('Lote 2', 5), cab = async l => (await um('select cabecas from lotes where id=$1', [l])).cabecas
const venda = (await um(`insert into rebanho_eventos(propriedade_id,lote_id,tipo,quantidade,valor_total) values ($1,$2,'venda',3,9000) returning id`, [f1, l1])).id
await q(`insert into rebanho_eventos(propriedade_id,lote_id,tipo,quantidade,lote_destino_id) values ($1,$2,'transferencia',7,$3)`, [f1, l1, l2])
eq('lote origem', await cab(l1), 10); eq('lote destino', await cab(l2), 12); eq('receita de animais', (await res()).rec, 34304)
await erro('vender mais do que tem', () => q(`insert into rebanho_eventos(propriedade_id,lote_id,tipo,quantidade) values ($1,$2,'venda',30)`, [f1, l1]), /animais suficientes/)
await q('update rebanho_eventos set excluido_em=now() where id=$1', [venda]); eq('excluir venda devolve animais', await cab(l1), 13); eq('e tira receita', (await res()).rec, 25304)
await q(`insert into rebanho_eventos(propriedade_id,lote_id,tipo,peso_medio) values ($1,$2,'pesagem',345)`, [f1, l1]); eq('peso', (await um('select peso_medio::float p from lotes where id=$1', [l1])).p, 345)
await q('update lotes set cabecas_iniciais=25 where id=$1', [l1]); eq('inicial corrigido', await cab(l1), 18)
// máquina
const dz = (await um(`insert into estoque_itens(propriedade_id,nome,categoria,unidade) values ($1,'Diesel','Combustível e lubrificantes','L') returning id`, [f1])).id
await q(`insert into estoque_movimentos(propriedade_id,item_id,tipo,quantidade,custo_unitario) values ($1,$2,'entrada',200,6)`, [f1, dz])
const mq = (await um(`insert into maquinas(propriedade_id,nome,tipo,horimetro_inicial) values ($1,'Trator','Trator',1000) returning id`, [f1])).id
const antes = (await res()).caixa
await q(`insert into maquina_eventos(propriedade_id,maquina_id,tipo,item_id,quantidade,horimetro,valor) values ($1,$2,'abastecimento',$3,50,1010,99999)`, [f1, mq, dz])
eq('diesel baixou', (await um('select saldo::float s from estoque_itens where id=$1', [dz])).s, 150)
eq('valor calculado', (await um(`select valor::float v from lancamentos where origem_tabela='maquina_eventos'`)).v, 300); eq('diesel não sai do caixa de novo', (await res()).caixa, antes)
eq('horímetro', (await um('select horimetro::float h from maquinas where id=$1', [mq])).h, 1010)
eq('histórico', (await um(`select count(*)::int>0 r from historico where registro_id=$1 and acao='restaurou'`, [op])).r, true)
await erro('histórico não se apaga', () => q('delete from historico'), /permission denied/)
await erro('nada se apaga direto', () => q('delete from lancamentos'), /permission denied/)
await erro('não remove a si mesmo', () => q('update perfis set ativo=false'), /próprio acesso/)
await q('select copiar_agora()'); eq('cópia registrada', (await um('select ultima_copia() is not null r')).r, true); await erro('cópia não é pública', () => q('select * from privado.copias'), /permission denied/)
// permissões
const c2 = (await um(`select autorizar_usuario('tecnico@x.com','tecnico') c`)).c; await raiz()
await q(`select consumir_codigo('tecnico@x.com',$1)`, [c2]); const tec = (await um(`insert into auth.users(email) values ('tecnico@x.com') returning id`)).id
await como(tec); eq('sem permissão não vê', (await q('select * from propriedades')).length, 0); eq('nem lançamentos', (await q('select * from lancamentos')).length, 0); eq('nem histórico', (await q('select * from historico')).length, 0)
await erro('não vira admin', () => q(`insert into permissoes values ($1,$2,'edicao')`, [tec, f1]), /row-level/)
eq('não promove a si mesmo', (await q(`update perfis set papel='admin' returning id`)).length, 0)
eq('técnico não vê cópia', (await um('select ultima_copia() u')).u, null); await erro('técnico não copia', () => q('select copiar_agora()'), /administrador/); await erro('não autoriza outros', () => q(`select autorizar_usuario('z@z.co','admin')`), /administrador/)
await como(vini); await q(`insert into permissoes values ($1,$2,'leitura')`, [tec, f1]); await como(tec)
eq('vê só a fazenda liberada', (await q('select nome from propriedades')).map(r => r.nome).join(), 'Fazenda A')
await erro('leitura não grava', () => q(`insert into tarefas(propriedade_id,titulo) values ($1,'xx')`, [f1]), /row-level/)
await como(vini); await q(`update permissoes set nivel='edicao'`); await como(tec); await salvar([{ item_id: it.id, quantidade: 10 }]); eq('edição grava com integração', (await item()).s, 190)
await erro('fazenda alheia', () => q(`insert into tarefas(propriedade_id,titulo) values ($1,'xx')`, [f2]), /row-level/)
await como(vini); await q('update perfis set ativo=false where id=$1', [tec]); await como(tec); eq('desativado não vê nada', (await q('select * from propriedades')).length, 0)
console.log(`${ok} verificações certas, ${falhas} falhas`); process.exit(falhas ? 1 : 0)
