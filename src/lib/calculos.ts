import type { Linha } from './banco'
import { comUn, data, diasEntre, dia, fimDoMes, hoje, iso, mesCurto, moeda, num, pct, somarDias } from './formato'
export type Dados = Record<string, Linha[]> & { fazenda?: any }
export type Periodo = { de: string; ate: string }
const N = (x: any) => Number(x) || 0
const soma = (l: Linha[], f: (x: Linha) => number) => l.reduce((a, x) => a + f(x), 0)
export const no = (p: Periodo) => (x: Linha) => x.data >= p.de && x.data <= p.ate
const div = (a: number, b: number) => b > 0 ? a / b : null
export const anterior = (p: Periodo): Periodo => {
  const mesCheio = p.de.endsWith('-01') && p.ate === fimDoMes(p.ate)
  if (mesCheio) { const a = dia(p.de), n = (dia(p.ate).getFullYear() - a.getFullYear()) * 12 + dia(p.ate).getMonth() - a.getMonth() + 1
    return { de: iso(new Date(a.getFullYear(), a.getMonth() - n, 1)), ate: somarDias(p.de, -1) } }
  const n = diasEntre(p.de, p.ate) + 1; return { de: somarDias(p.de, -n), ate: somarDias(p.de, -1) }
}
export const variacao = (a: number | null, b: number | null) => a != null && b ? ((a - b) / Math.abs(b)) * 100 : null
/** parcela do lançamento que pertence à atividade; o que é compartilhado se divide sem duplicar */
export const parcela = (l: Linha, at: string, rateio: number) => l.atividade === at ? 1 : l.atividade === 'ambas' && (at === 'leite' || at === 'corte')
  ? (at === 'leite' ? N(l.rateio_leite ?? rateio) : 100 - N(l.rateio_leite ?? rateio)) / 100 : 0
export function resultado(D: Dados, p: Periodo, at?: string) {
  const r = N(D.fazenda?.rateio_leite ?? 50), l = D.lancamentos.filter(x => x.afeta_resultado && no(p)(x))
  const v = (t: string) => soma(l.filter(x => x.tipo === t), x => N(x.valor) * (at ? parcela(x, at, r) : 1))
  const receita = v('receita'), variavel = v('custo_variavel'), fixo = v('custo_fixo'), custo = variavel + fixo
  return { receita, variavel, fixo, custo, bruta: receita - variavel, liquida: receita - custo, margem: receita > 0 ? (receita - custo) / receita * 100 : null, n: l.length }
}
export function porCategoria(D: Dados, p: Periodo, tipo: 'custo' | 'receita', at?: string) {
  const r = N(D.fazenda?.rateio_leite ?? 50), m = new Map<string, number>()
  for (const x of D.lancamentos) if (x.afeta_resultado && no(p)(x) && (x.tipo === 'receita') === (tipo === 'receita')) {
    const v = N(x.valor) * (at ? parcela(x, at, r) : 1); if (v) m.set(x.categoria, (m.get(x.categoria) ?? 0) + v) }
  return [...m].map(([nome, valor]) => ({ nome, valor })).sort((a, b) => b.valor - a.valor)
}
export function caixa(D: Dados, p: Periodo) {
  const c = D.lancamentos.filter(x => x.afeta_caixa), s = (x: Linha) => x.tipo === 'receita' ? N(x.valor) : -N(x.valor)
  const pagos = c.filter(x => x.pago_em && x.pago_em >= p.de && x.pago_em <= p.ate), ab = c.filter(x => !x.pago_em), h = hoje()
  return { entradas: soma(pagos.filter(x => x.tipo === 'receita'), s), saidas: -soma(pagos.filter(x => x.tipo !== 'receita'), s),
    saldo: soma(c.filter(x => x.pago_em && x.pago_em <= p.ate), s), receber: soma(ab.filter(x => x.tipo === 'receita'), s), pagar: -soma(ab.filter(x => x.tipo !== 'receita'), s),
    vencidas: ab.filter(x => x.vencimento && x.vencimento < h) }
}
export function meses(D: Dados, ate: string, n = 6) {
  const f = dia(ate)
  return Array.from({ length: n }, (_, i) => { const d = new Date(f.getFullYear(), f.getMonth() - n + 1 + i, 1), de = iso(d), p = { de, ate: fimDoMes(de) }
    return { mes: mesCurto(de), p, ...resultado(D, p), cats: porCategoria(D, p, 'custo') } })
}
export function leite(D: Dados, p: Periodo) {
  const prod = D.producao_leite.filter(no(p)), vend = D.leite_vendas.filter(no(p)), r = resultado(D, p, 'leite')
  const produzidos = soma(prod, x => N(x.litros)), vendidos = soma(vend, x => N(x.litros)), litros = Math.max(produzidos, vendidos) /* anotação diária incompleta não pode encarecer o litro */
  const rv = soma(vend, x => N(x.litros) * N(x.preco_litro)), vacas = soma(D.lotes.filter(x => x.em_lactacao), x => N(x.cabecas))
  const dias = new Set(prod.map(x => x.data)).size, contadas = prod.filter(x => x.vacas)
  const porVaca = contadas.length ? div(soma(contadas, x => N(x.litros)), soma(contadas, x => N(x.vacas))) : dias ? div(produzidos / dias, vacas) : null
  const preco = div(rv, vendidos), custoLitro = litros && r.custo ? r.custo / litros : null, vl = div(r.variavel, litros)
  return { ...r, produzidos, vendidos, litros, vacas, dias, descarte: soma(prod, x => N(x.descarte)), porVaca, preco, custoLitro,
    margemLitro: preco != null && custoLitro != null ? preco - custoLitro : null, equilibrio: preco != null && vl != null && preco > vl && r.fixo > 0 ? r.fixo / (preco - vl) : null }
}
const deCorte = (l: Linha) => l.atividade !== 'leite'
export function corte(D: Dados, p: Periodo) {
  const r = resultado(D, p, 'corte'), lotes = D.lotes.filter(deCorte), cabecas = soma(lotes, x => N(x.cabecas))
  let kg = 0, dias = 0
  for (const l of lotes) {
    const ps = [...(l.peso_inicial ? [{ data: l.data_inicial, peso: N(l.peso_inicial) }] : []), ...D.rebanho_eventos.filter(e => e.lote_id === l.id && e.tipo === 'pesagem').map(e => ({ data: e.data, peso: N(e.peso_medio) }))].sort((a, b) => a.data < b.data ? -1 : 1)
    for (let i = 1; i < ps.length; i++) { const [a, b] = [ps[i - 1], ps[i]], t = diasEntre(a.data, b.data); if (t <= 0) continue
      const de = a.data > p.de ? a.data : p.de, ate = b.data < p.ate ? b.data : p.ate, d = diasEntre(de, ate); if (d <= 0) continue
      kg += (b.peso - a.peso) / t * d * N(l.cabecas); dias += d * N(l.cabecas) }
  }
  const arrobas = kg > 0 ? kg / 30 : null
  return { ...r, cabecas, gmd: div(kg, dias), arrobas, custoArroba: arrobas && r.custo ? r.custo / arrobas : null, custoCabeca: r.custo ? div(r.custo, cabecas) : null,
    vendidas: soma(D.rebanho_eventos.filter(e => e.tipo === 'venda' && no(p)(e) && lotes.some(l => l.id === e.lote_id)), e => N(e.quantidade)),
    mortes: soma(D.rebanho_eventos.filter(e => e.tipo === 'morte' && no(p)(e) && lotes.some(l => l.id === e.lote_id)), e => N(e.quantidade)) }
}
export function rebanho(D: Dados) {
  const cabecas = soma(D.lotes, x => N(x.cabecas)), comPeso = D.lotes.filter(x => x.peso_medio && x.cabecas), ua = soma(comPeso, x => N(x.cabecas) * N(x.peso_medio) / 450)
  const pasto = N(D.fazenda?.area_pastagem) || soma(D.areas.filter(a => a.uso === 'Pastagem' || a.uso === 'Recria'), a => N(a.area_ha))
  return { cabecas, peso: div(soma(comPeso, x => N(x.cabecas) * N(x.peso_medio)), soma(comPeso, x => N(x.cabecas))), ua: ua || null, pasto, lotacao: cabecas ? div(cabecas, pasto) : null, uaHa: ua ? div(ua, pasto) : null }
}
export function cultivo(D: Dados, c: Linha) {
  const l = D.lancamentos.filter(x => x.afeta_resultado && x.cultivo_id === c.id), col = D.colheitas.filter(x => x.cultivo_id === c.id), ha = N(c.area_ha)
  const custo = soma(l.filter(x => x.tipo !== 'receita'), x => N(x.valor)), receita = soma(l.filter(x => x.tipo === 'receita'), x => N(x.valor)), colhido = soma(col, x => N(x.quantidade))
  return { custo, receita, colhido, custoHa: custo ? custo / ha : null, produtividade: colhido ? colhido / ha : null, custoUn: custo && colhido ? custo / colhido : null, margem: receita - custo }
}
export function agricola(D: Dados, p: Periodo) {
  const ativos = D.cultivos.filter(c => c.status === 'em_andamento')
  return { ...resultado(D, p, 'agricola'), ativos, area: soma(ativos, c => N(c.area_ha)) }
}
export const totalOrcamento = (o: Linha) => {
  const ha = soma(o.itens ?? [], (i: any) => N(i.qtd) * N(i.valor)), area = N(o.area_ha), receita = N(o.produtividade) * area * N(o.preco)
  return { ha, total: ha * area, producao: N(o.produtividade) * area, receita, lucro: receita - ha * area, margem: receita > 0 ? (receita - ha * area) / receita * 100 : null,
    prodMin: N(o.preco) > 0 ? ha / N(o.preco) : null, precoMin: N(o.produtividade) > 0 ? ha / N(o.produtividade) : null }
}
export const estoqueValor = (D: Dados) => soma(D.estoque_itens, x => N(x.saldo) * N(x.custo_medio))
export const abaixoMinimo = (D: Dados) => D.estoque_itens.filter(x => N(x.estoque_minimo) > 0 && N(x.saldo) < N(x.estoque_minimo))
export type Alerta = { grave: boolean; texto: string; ir: string }
export function alertas(D: Dados): Alerta[] {
  const h = hoje(), a: Alerta[] = [], v = caixa(D, { de: h, ate: h }).vencidas
  if (v.length) a.push({ grave: true, texto: `${v.length} ${v.length > 1 ? 'contas vencidas' : 'conta vencida'}, ${moeda(soma(v, x => N(x.valor)))}`, ir: 'financeiro-lancamentos' })
  for (const i of abaixoMinimo(D)) a.push({ grave: N(i.saldo) === 0, texto: `${i.nome}: ${N(i.saldo) ? `restam ${comUn(i.saldo, i.unidade, 0, 1)}` : 'acabou'} (mínimo ${comUn(i.estoque_minimo, i.unidade, 0, 1)})`, ir: 'estoque' })
  for (const i of D.estoque_itens) if (i.validade && N(i.saldo) > 0 && i.validade <= somarDias(h, 30)) a.push({ grave: i.validade < h, texto: `${i.nome} ${i.validade < h ? 'venceu' : 'vence'} em ${data(i.validade)}`, ir: 'estoque' })
  for (const m of D.maquinas) { if (m.status === 'inativa') continue
    const falta = m.revisao_horimetro ? N(m.revisao_horimetro) - N(m.horimetro) : null
    if (falta != null && falta <= 50) a.push({ grave: falta <= 0, texto: `${m.nome}: revisão ${falta <= 0 ? 'atrasada' : `em ${num(falta, 0, 1)} h`}`, ir: 'maquinas' })
    else if (m.revisao_data && m.revisao_data <= somarDias(h, 15)) a.push({ grave: m.revisao_data < h, texto: `${m.nome}: revisão em ${data(m.revisao_data)}`, ir: 'maquinas' }) }
  return a.sort((x, y) => +y.grave - +x.grave)
}
/** frases montadas só com números que existem; o consultor revisa antes de enviar */
export function sugerirConclusoes(D: Dados, p: Periodo): string {
  const r = resultado(D, p), a = resultado(D, anterior(p)), f: string[] = [], c = porCategoria(D, p, 'custo'), lt = leite(D, p), ct = corte(D, p), meta = D.fazenda?.meta_margem
  if (!r.n) return ''
  f.push(`No período, a fazenda teve receita de ${moeda(r.receita)} e custo de ${moeda(r.custo)}, com ${r.liquida >= 0 ? 'margem líquida' : 'prejuízo'} de ${moeda(Math.abs(r.liquida))}${r.margem != null ? ` (${pct(r.margem)} da receita)` : ''}.`)
  const vc = variacao(r.custo, a.custo), vr = variacao(r.receita, a.receita)
  if (vc != null && vr != null) f.push(`Em relação ao período anterior, a receita ${vr >= 0 ? 'subiu' : 'caiu'} ${pct(Math.abs(vr))} e o custo ${vc >= 0 ? 'subiu' : 'caiu'} ${pct(Math.abs(vc))}.`)
  if (meta && r.margem != null) f.push(r.margem >= N(meta) ? `A margem ficou acima da meta de ${pct(N(meta), 0)}.` : `A margem ficou abaixo da meta de ${pct(N(meta), 0)}.`)
  if (c[0]) f.push(`${c[0].nome} pesou mais nas despesas: ${moeda(c[0].valor)}, ${pct(c[0].valor / r.custo * 100, 0)} do total${c[1] ? `. Depois veio ${c[1].nome.toLowerCase()}, com ${moeda(c[1].valor)}` : ''}.`)
  if (lt.custoLitro != null) f.push(`O litro de leite custou ${moeda(lt.custoLitro, 2)}${lt.preco != null ? ` e foi vendido a ${moeda(lt.preco, 2)}, ${lt.margemLitro! >= 0 ? 'sobra' : 'perda'} de ${moeda(Math.abs(lt.margemLitro!), 2)} por litro` : ''}.`)
  if (ct.gmd != null) f.push(`O gado de corte ganhou em média ${comUn(ct.gmd, 'kg por dia', 2)}${ct.custoArroba != null ? `, com custo de ${moeda(ct.custoArroba)} por arroba produzida` : ''}.`)
  const b = abaixoMinimo(D); if (b.length) f.push(`${b.length > 1 ? 'Estão' : 'Está'} abaixo do estoque mínimo: ${b.map(x => x.nome).join(', ')}.`)
  return [f.slice(0, 2).join(' '), f.slice(2).join(' ')].filter(Boolean).join('\n')
}
/** custo de cada talhão ou piquete: o que foi lançado nele, no cultivo dele ou no lote que está nele */
export function porArea(D: Dados, p: Periodo) {
  const op = new Map(D.operacoes.map(o => [o.id, o])), ins = new Map(D.operacao_insumos.map(i => [i.id, i.operacao_id])), lote = new Map(D.lotes.map(l => [l.id, l.area_id])), cul = new Map(D.cultivos.map(c => [c.id, c.area_id])), m = new Map<string, number>(); let sem = 0
  for (const l of D.lancamentos) { if (!l.afeta_resultado || l.tipo === 'receita' || !no(p)(l)) continue
    const o = op.get(l.origem_tabela === 'operacoes' ? l.origem_id : l.origem_tabela === 'operacao_insumos' ? ins.get(l.origem_id) : null), a = l.area_id ?? cul.get(l.cultivo_id) ?? (o ? lote.get(o.lote_id) : null)
    if (a && D.areas.some(x => x.id === a)) m.set(a, (m.get(a) ?? 0) + N(l.valor)); else sem += N(l.valor) }
  return { sem, areas: D.areas.map(a => ({ a, custo: m.get(a.id) ?? 0, ha: (m.get(a.id) ?? 0) / N(a.area_ha), cabecas: soma(D.lotes.filter(l => l.area_id === a.id), l => N(l.cabecas)) })).sort((x, y) => y.custo - x.custo) }
}
