import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { CopySimple, ClockCounterClockwise, Plus, Trash } from '@phosphor-icons/react'
import type { Linha } from '../lib/banco'
import type { Dados } from '../lib/calculos'
import { E, MODULO_DE, TIPO_OP, custoOperacao, nome, rot, type Campo } from '../lib/entidades'
import { useApp, type Passo } from '../lib/contexto'
import { comUn, data, dia, escreverNumero, hoje, iso, lerNumero, moeda, num } from '../lib/formato'
import { Chave, Confirmar, Gaveta } from './pecas'
const vem = (x: any) => typeof x === 'function' ? x() : x
const ehNum = (c: Campo) => c.t === 'numero' || c.t === 'moeda'
export function Entrada({ c, v, bruto, mudar, erro, D, travado }: { c: Campo; v: Linha; bruto: any; mudar: (x: any) => void; erro?: string; D: Dados; travado?: boolean }) {
  const id = useId(), p = { id, disabled: travado, 'aria-invalid': !!erro, 'aria-describedby': erro || c.aj ? id + 'a' : undefined }, un = c.t === 'moeda' && !c.un ? '' : c.un?.(v, D)
  if (c.t === 'sim') return <div className="cp l"><Chave v={!!bruto} mudar={mudar}>{c.r}</Chave>{c.aj && <small>{c.aj}</small>}</div>
  const ops = c.t === 'ref' ? D[c.ref!].filter(x => !c.refFiltro || c.refFiltro(x, v)).map(x => ({ v: x.id, r: nome(D, c.ref!, x.id) })) : c.op ?? [], obr = typeof c.obr === 'function' ? c.obr(v) : c.obr
  return <div className={'cp' + (c.largo || c.t === 'longo' || c.t === 'multi' ? ' l' : '')}>{c.t === 'multi' ? <span className="rotulo">{c.r}</span> : <label htmlFor={id}>{c.r}{!obr && <span className="suave" style={{ fontWeight: 400 }}> (opcional)</span>}</label>}
    {c.t === 'longo' ? <textarea {...p} value={bruto ?? ''} onChange={e => mudar(e.target.value)} />
      : c.t === 'select' || c.t === 'ref' ? <select {...p} value={bruto ?? ''} onChange={e => mudar(e.target.value || null)}><option value="">{ops.length ? 'Escolha' : c.t === 'ref' ? `Nenhum cadastro de ${E[c.ref!].varios}` : 'Escolha'}</option>{ops.map(o => <option key={o.v} value={o.v}>{o.r}</option>)}</select>
      : c.t === 'multi' ? <div className="fichas">{ops.map(o => { const l: string[] = bruto ?? []; return <button key={o.v} type="button" className="ficha" aria-pressed={l.includes(o.v)} onClick={() => mudar(l.includes(o.v) ? l.filter(x => x !== o.v) : [...l, o.v])}>{o.r}</button> })}</div>
      : c.t === 'data' ? <input {...p} type="date" value={bruto ?? ''} onChange={e => mudar(e.target.value || null)} />
      : ehNum(c) ? <div className="cun" style={{ ['--u' as any]: un ? `${un.length * 9 + 24}px` : '12px' }}><input {...p} inputMode={c.sinal ? 'text' : 'decimal'} className="num" value={bruto ?? ''} placeholder={c.t === 'moeda' ? 'R$ 0,00' : ''} onChange={e => mudar(e.target.value)} />{un && <i>{un}</i>}</div>
      : <><input {...p} list={c.t === 'sugestao' ? id + 'l' : undefined} value={bruto ?? ''} maxLength={160} onChange={e => mudar(e.target.value)} />{c.t === 'sugestao' && <datalist id={id + 'l'}>{ops.map(o => <option key={o.v} value={o.v} />)}</datalist>}</>}
    {(erro || c.aj) && <small id={id + 'a'} className={erro ? 'erro' : ''} role={erro ? 'alert' : undefined}>{erro ?? c.aj}</small>}</div>
}
export function lerCampos(campos: Campo[], b: Linha) {
  const v: Linha = {}, erros: Record<string, string> = {}
  for (const c of campos) { let x = b[c.k]; if (ehNum(c)) x = typeof x === 'string' ? lerNumero(x) : x ?? null; else if (typeof x === 'string') x = x.trim() || null; v[c.k] = x ?? null }
  for (const c of campos) { if (c.se && !c.se(v)) { v[c.k] = c.t === 'sim' ? !!vem(c.pad) : c.k === 'afeta_caixa' ? false : ['valor', 'descarte', 'atividade', 'quantidade', 'rateio_leite'].includes(c.k) && c.pad !== undefined ? vem(c.pad) : null; continue }
    const x = v[c.k], obr = typeof c.obr === 'function' ? c.obr(v) : c.obr
    if (ehNum(c) && Number.isNaN(x)) erros[c.k] = 'Digite só números, como 1.250,50.'
    else if (x == null || x === '') { if (obr) erros[c.k] = 'Preencha este campo.'; else if (c.pad !== undefined && ehNum(c)) v[c.k] = vem(c.pad) }
    else if (ehNum(c)) { if (c.inteiro && !Number.isInteger(x)) erros[c.k] = 'Use um número inteiro.'; else if (c.min != null && x < c.min && !(c.sinal && (v.tipo === 'ajuste') && x !== 0)) erros[c.k] = c.min <= .01 && c.min > 0 ? 'O valor precisa ser maior que zero.' : `O mínimo é ${num(c.min, 0, 2)}.`; else if (c.max != null && x > c.max) erros[c.k] = `O máximo é ${num(c.max)}.` }
    else if (c.t === 'data' && (x < '1950-01-01' || x > '2100-12-31')) erros[c.k] = 'Confira o ano.' }
  return { v, erros }
}
function Historico({ id }: { id: string }) {
  const { banco, D } = useApp(), [l, setL] = useState<Linha[] | null>(null); useEffect(() => { banco.listar('historico', { registro_id: id }, 'em', 50).then(setL).catch(() => setL([])) }, [id, banco])
  if (!l) return <p className="suave">Carregando…</p>
  if (!l.length) return <p className="suave">Sem alterações registradas.</p>
  const ig = ['atualizado_em', 'excluido_em', 'criado_em', 'criado_por', 'id', 'propriedade_id'], mostra = (v: any) => v == null || v === '' ? 'vazio' : typeof v === 'object' ? '…' : /^\d{4}-\d\d-\d\d$/.test(v) ? data(v) : String(v).slice(0, 60)
  return <ul className="hist">{l.map(h => { const cs = E[h.tabela]?.campos ?? []; return <li key={h.id}><b>{D.perfis.find(p => p.id === h.usuario_id)?.nome ?? 'Sistema'} {h.acao}</b> <span className="suave peq">{new Date(h.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span>
    {h.acao === 'editou' && Object.keys(h.depois).filter(k => !ig.includes(k) && JSON.stringify(h.antes[k]) !== JSON.stringify(h.depois[k])).slice(0, 8).map(k => { const c = cs.find(x => x.k === k), f = (v: any) => c?.ref ? nome(D, c.ref, v) : c?.op ? rot(c.op, v) : mostra(v); return <div key={k} className="peq">{c?.r ?? k.replace(/_/g, ' ')}: {f(h.antes[k])} para {f(h.depois[k])}</div> })}</li> })}</ul>
}
export function Formulario() { const { form } = useApp(), ult = useRef(form); if (form) ult.current = form
  const f = form ?? ult.current; if (!f || E[f.ent].formulario === 'orcamento') return null; return <Interno key={f.seq} ent={f.ent} registro={f.registro} iniciais={f.iniciais} aberta={!!form} /> }
function Interno({ ent, registro, iniciais, aberta }: { ent: string; registro?: Linha; iniciais?: Linha; aberta: boolean }) {
  const { D, fazenda, banco, fazer, fecharForm, edita, admin, abrir } = useApp(), e = E[ent], op = e.formulario === 'operacao', modulo = registro?.modulo ?? iniciais?.modulo ?? 'agricola'
  const campos = useMemo<Campo[]>(() => op ? [
    { k: 'tipo', r: modulo === 'agricola' ? 'Operação' : 'Manejo', t: 'select', op: TIPO_OP[modulo].map(v => ({ v, r: v })), obr: true }, { k: 'data', r: 'Data', t: 'data', obr: true, pad: hoje },
    ...(modulo === 'agricola' ? [{ k: 'cultivo_id', r: 'Cultivo', t: 'ref', ref: 'cultivos' }, { k: 'area_id', r: 'Talhão', t: 'ref', ref: 'areas' }, { k: 'area_ha', r: 'Área trabalhada', t: 'numero', min: .01, un: () => 'ha' }, { k: 'maquina_id', r: 'Máquina', t: 'ref', ref: 'maquinas' }, { k: 'horas_maquina', r: 'Horas de máquina', t: 'numero', min: 0, un: () => 'h', se: (v: Linha) => !!v.maquina_id }]
      : [{ k: 'lote_id', r: 'Lote', t: 'ref', ref: 'lotes', obr: true, refFiltro: (x: Linha) => x.atividade === 'ambas' || x.atividade === modulo }, { k: 'cabecas', r: 'Animais atendidos', t: 'numero', inteiro: true, min: 1 }]) as Campo[],
    { k: 'custo_servico', r: 'Serviço ou mão de obra', t: 'moeda', min: 0, pad: 0, aj: 'Pago à parte. O custo dos insumos é calculado.' }, { k: 'responsavel', r: 'Responsável', t: 'texto' }, { k: 'descricao', r: 'Observações', t: 'longo' }] : e.campos, [op, modulo, e])
  const ini = useMemo(() => { const b: Linha = {}; for (const c of campos) { let x = registro ? registro[c.k] : iniciais?.[c.k] ?? vem(c.pad); if (ehNum(c)) x = escreverNumero(x); b[c.k] = x ?? null } return b }, [])
  const [id] = useState(() => registro?.id ?? crypto.randomUUID()), [b, setB] = useState(ini), [erros, setErros] = useState<Record<string, string>>({}), [geral, setGeral] = useState<string | null>(null), [ocupado, setO] = useState(false), [pergunta, setP] = useState<'' | 'sair' | 'excluir' | 'igual'>(''), [hist, setH] = useState(false)
  const insIni = useMemo(() => op && registro ? D.operacao_insumos.filter(i => i.operacao_id === registro.id).map(i => ({ item_id: i.item_id, q: escreverNumero(i.quantidade), antes: +i.quantidade, custo: +i.custo_unitario })) : [], [])
  const [ins, setIns] = useState<{ item_id: string; q: string; antes?: number; custo?: number }[]>(insIni), v = lerCampos(campos, b).v, sujo = JSON.stringify(b) !== JSON.stringify(ini) || JSON.stringify(ins) !== JSON.stringify(insIni)
  const auto = !!registro?.origem_tabela, livres = ent === 'lancamentos' ? ['vencimento', 'pago_em', 'observacoes', 'rateio_leite'] : [], pode = edita && (!e.global || admin) && !(auto && !livres.length)
  const fechar = () => sujo && !ocupado && pode ? setP('sair') : fecharForm()
  async function salvar(mesmoIgual = false) {
    const { v, erros: er } = lerCampos(campos, b); setErros(er); setGeral(null); setP('')
    if (Object.keys(er).length) { setTimeout(() => document.querySelector<HTMLElement>('.gaveta [aria-invalid=true]')?.focus()); return }
    let extra: Linha[] = []
    if (op) { extra = ins.filter(i => i.item_id || i.q).map(i => ({ item_id: i.item_id, quantidade: lerNumero(i.q) })); if (extra.some(i => !i.item_id || !(i.quantidade > 0))) return setGeral('Escolha o insumo e uma quantidade maior que zero em cada linha.')
      if (modulo === 'agricola' && !v.cultivo_id && !v.area_id) return setGeral('Informe o cultivo ou o talhão.') }
    const g = e.validar?.(Object.assign(v, { id }), D); if (g) return setGeral(g)
    if (ent === 'lancamentos') { v.natureza = v.categoria === 'Depreciação' ? 'gerencial' : v.categoria === 'Juros e tarifas' ? 'financeira' : 'operacional'
      if (!registro && !mesmoIgual && D.lancamentos.some(l => l.data === v.data && +l.valor === v.valor && l.categoria === v.categoria && l.descricao.toLowerCase() === v.descricao.toLowerCase())) return setP('igual') }
    setO(true); const { id: _, ...sem } = v, dados = e.global ? sem : { ...sem, propriedade_id: fazenda!.id }
    const falha = await fazer(async () => {
      if (op) await banco.rpc('salvar_operacao', { p: { ...dados, id, modulo }, p_insumos: extra })
      else if (registro) await banco.alterar(e.tabela, id, auto ? Object.fromEntries(livres.map(k => [k, sem[k]])) : sem)
      else await banco.inserir(e.tabela, { ...dados, id })
    }, `${e.um[0].toUpperCase() + e.um.slice(1)} ${registro ? 'atualizad' : 'salv'}${e.fem ? 'a' : 'o'}`, undefined, registro ? undefined : percurso(sem, extra))
    setO(false); if (falha) setGeral(falha); else fecharForm()
  }
  /** o que este registro mexeu nos outros módulos, para mostrar o caminho no aviso */
  function percurso(s: Linha, ex: Linha[]): Passo[] {
    const it = (i: string) => D.estoque_itens.find(x => x.id === i), q = (n: number, i: string) => comUn(n, it(i)?.unidade ?? '', 0, 2), d = ''
    if (op) { const c = ex.reduce((a, x) => a + x.quantidade * +(it(x.item_id)?.custo_medio ?? 0), 0) + (s.custo_servico || 0); return [{ d: modulo, r: s.tipo, v: 'registrada' }, ...ex.slice(0, 1).map(x => ({ d: 'estoque', r: it(x.item_id)?.nome ?? '', v: '−' + q(x.quantidade, x.item_id) + (ex.length > 1 ? ` e mais ${ex.length - 1}` : '') })), ...(c ? [{ d: 'financeiro', r: 'Custo', v: moeda(c, 2) }] : [])] }
    if (ent === 'maquina_eventos') { const c = s.item_id ? s.quantidade * +(it(s.item_id)?.custo_medio ?? 0) : s.valor; return [{ d, r: nome(D, 'maquinas', s.maquina_id), v: 'registrado' }, ...(s.item_id ? [{ d: 'estoque', r: it(s.item_id)!.nome, v: '−' + q(s.quantidade, s.item_id) }] : []), ...(c ? [{ d: 'financeiro', r: 'Custo', v: moeda(c, 2) }] : [])] }
    if (ent === 'estoque_movimentos' && s.tipo === 'entrada') return [{ d: 'estoque', r: it(s.item_id)!.nome, v: '+' + q(s.quantidade, s.item_id) }, { d: 'financeiro', r: 'Sai do caixa', v: moeda(s.quantidade * s.custo_unitario, 2) }]
    if (ent === 'leite_vendas') return [{ d, r: s.comprador, v: comUn(s.litros, 'L') }, { d: 'financeiro', r: 'Receita', v: moeda(s.litros * s.preco_litro, 2) }]
    if (ent === 'rebanho_eventos' && s.valor_total) return [{ d, r: nome(D, 'lotes', s.lote_id), v: `${s.tipo === 'venda' ? '−' : '+'}${s.quantidade} animais` }, { d: 'financeiro', r: s.tipo === 'venda' ? 'Receita' : 'Custo', v: moeda(s.valor_total, 2) }]
    return []
  }
  async function excluir() { setO(true); const falha = await fazer(() => banco.alterar(e.tabela, id, { excluido_em: new Date().toISOString() }), `${e.um[0].toUpperCase() + e.um.slice(1)} na lixeira`, () => banco.alterar(e.tabela, id, { excluido_em: null })); setO(false); setP(''); if (falha) setGeral(falha); else fecharForm() }
  const totalIns = ins.reduce((a, i) => { const it = D.estoque_itens.find(x => x.id === i.item_id); return a + (lerNumero(i.q) || 0) * (i.custo ?? Number(it?.custo_medio ?? 0)) }, 0)
  const tit = registro ? e.titulo(registro, D) : op ? (modulo === 'agricola' ? 'Nova operação agrícola' : `Novo manejo de ${modulo}`) : `${e.fem ? 'Nova' : 'Novo'} ${e.um}`
  return <Gaveta aberta={aberta} titulo={tit} fechar={fechar} rodape={pergunta === 'sair' ? <Confirmar texto="Há mudanças que ainda não foram salvas." sim="Descartar mudanças" aoSim={fecharForm} nao={() => setP('')} />
    : pergunta === 'excluir' ? <Confirmar texto={`Excluir ${e.fem ? 'esta' : 'este'} ${e.um}? ${ent === 'operacoes' || ent === 'maquina_eventos' || ent === 'rebanho_eventos' || ent === 'leite_vendas' || ent === 'colheitas' || ent === 'estoque_movimentos' ? 'O estoque, o rebanho e o financeiro ligados a este registro também voltam atrás. ' : ''}Dá para restaurar pela lixeira.`} sim="Excluir" aoSim={excluir} nao={() => setP('')} />
    : pergunta === 'igual' ? <Confirmar texto="Já existe um lançamento igual nesta data, com o mesmo valor e descrição." sim="Salvar mesmo assim" aoSim={() => salvar(true)} nao={() => setP('')} />
    : <>{registro && pode && !auto && <button className="bt x" disabled={ocupado} onClick={() => setP('excluir')}><Trash size={19} />Excluir</button>}
      {registro && ent === 'lancamentos' && !auto && pode && <button className="bt s" disabled={ocupado} onClick={() => { const d = dia(registro.data), n = new Date(d.getFullYear(), d.getMonth() + 1, 1), x = iso(new Date(n.getFullYear(), n.getMonth(), Math.min(d.getDate(), new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate()))); abrir('lancamentos', undefined, { ...registro, data: x, pago_em: null, vencimento: null }) }}><CopySimple size={19} />Repetir no mês seguinte</button>}
      <span className="esp" />{pode ? <button className="bt p" disabled={ocupado} onClick={() => salvar()}>{ocupado ? 'Salvando…' : 'Salvar'}</button> : <button className="bt s" onClick={fecharForm}>Fechar</button>}</>}>
    {geral && <div className="nota erro" role="alert">{geral}</div>}
    {auto && <div className="nota">Gerado automaticamente pelo módulo de {MODULO_DE[registro!.origem_tabela]}. {livres.length ? 'Aqui você pode mudar o vencimento e o pagamento; o resto muda na origem.' : 'Para mudar, edite o registro de origem.'}</div>}
    {!auto && e.aviso && <div className="nota">{e.aviso}</div>}
    <form className="fm" onSubmit={ev => { ev.preventDefault(); if (pode && !ocupado) salvar() }}>{campos.filter(c => !c.se || c.se(v)).map(c => <Entrada key={c.k} c={c} v={v} D={D} bruto={b[c.k]} erro={erros[c.k]} travado={!pode || (auto && !livres.includes(c.k))} mudar={x => { setB(o => { const n = { ...o, [c.k]: x }; if (c.k === 'cultivo_id' && op) { const cu = D.cultivos.find(q => q.id === x); if (cu) { n.area_id = cu.area_id; n.area_ha = escreverNumero(cu.area_ha) } } if (c.k === 'lote_id' && op) n.cabecas = escreverNumero(D.lotes.find(q => q.id === x)?.cabecas || ''); return n }); setErros(({ [c.k]: _, ...r }) => r) }} />)}<button type="submit" hidden /></form>
    {op && <section style={{ marginTop: 24 }}><h3 style={{ marginBottom: 10 }}>Insumos usados</h3>
      {!D.estoque_itens.length && <p className="suave">Cadastre itens no estoque para dar baixa por aqui.</p>}
      {ins.map((i, n) => { const it = D.estoque_itens.find(x => x.id === i.item_id), q = lerNumero(i.q) || 0, disp = Number(it?.saldo ?? 0) + (i.antes && insIni.some(y => y.item_id === i.item_id) ? i.antes : 0); return <div className="ins" key={n}><select aria-label="Insumo" disabled={!pode} value={i.item_id} onChange={ev => setIns(l => l.map((x, k) => k === n ? { item_id: ev.target.value, q: x.q } : x))}><option value="">Escolha o insumo</option>{D.estoque_itens.filter(x => x.id === i.item_id || !ins.some(y => y.item_id === x.id)).map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}</select>
        <div className="cun" style={{ ['--u' as any]: '44px' }}><input aria-label="Quantidade" disabled={!pode} inputMode="decimal" className="num" value={i.q} onChange={ev => setIns(l => l.map((x, k) => k === n ? { ...x, q: ev.target.value } : x))} /><i>{it?.unidade}</i></div>{pode && <button className="ic" aria-label="Tirar insumo" onClick={() => setIns(l => l.filter((_, k) => k !== n))}><Trash size={19} /></button>}
        {it && <small className={q > disp ? 'grave' : ''}>{q > disp ? `Só há ${comUn(disp, it.unidade, 0, 2)} em estoque.` : `Disponível: ${comUn(disp, it.unidade, 0, 2)}. Custo: ${moeda(q * (i.custo ?? it.custo_medio), 2)}`}</small>}</div> })}
      {pode && D.estoque_itens.length > ins.length && <button className="bt s c" onClick={() => setIns(l => [...l, { item_id: '', q: '' }])}><Plus size={17} />Adicionar insumo</button>}
      <div className="linhas" style={{ marginTop: 16 }}><div><span>Custo total desta operação</span><b>{moeda(totalIns + (v.custo_servico || 0), 2)}</b></div></div></section>}
    {registro && <section style={{ marginTop: 26 }}>{hist ? <><h3>Histórico</h3><Historico id={id} /></> : <button className="bt s c" onClick={() => setH(true)}><ClockCounterClockwise size={18} />Ver histórico</button>}</section>}
  </Gaveta>
}
export { custoOperacao }
