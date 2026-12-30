import { useEffect, useId, useRef, useState } from 'react'
import { animate, motion, useReducedMotion } from 'motion/react'
import type { Linha } from '../lib/banco'
import { corDe, fatias, sobre, type Fatia } from '../lib/cores'
import { comUn, moeda, num, pct } from '../lib/formato'
import { useLargura } from './pecas'
export const teto = (v: number) => { if (v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)); return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map(k => k * p).find(x => x >= v)! }
export const curto = (v: number) => Math.abs(v) >= 1e6 ? `${num(v / 1e6, 0, 1)} mi` : Math.abs(v) >= 1e3 ? `${num(v / 1e3, 0, 1)} mil` : num(v)
export const COR = { receita: '#1c7a42', custo: '#838d86' }
/** as fatias deslizam do período anterior para o novo em vez de trocar de repente */
function useVivas(alvo: Fatia[]) {
  const de = useRef<Fatia[]>(alvo), [l, setL] = useState(alvo), chave = alvo.map(x => x.nome + x.valor).join(), parado = useReducedMotion()
  useEffect(() => { const a = de.current; if (parado || a === alvo) { de.current = alvo; setL(alvo); return }
    const c = animate(0, 1, { duration: .7, ease: [.3, .7, .2, 1], onUpdate: t => { const n = alvo.map(x => { const y = a.find(q => q.nome === x.nome); return { ...x, pct: (y?.pct ?? 0) + (x.pct - (y?.pct ?? 0)) * t } }), s = n.reduce((q, x) => q + x.pct, 0) || 1; de.current = t === 1 ? alvo : n.map(x => ({ ...x, pct: x.pct / s * 100 })); setL(de.current) } }); return () => c.stop() }, [chave])
  return l
}
export function Pizza({ itens, escolher }: { itens: { nome: string; valor: number }[]; escolher?: (c: string) => void }) {
  const l = useVivas(fatias(itens)), tot = itens.reduce((a, x) => a + x.valor, 0), [s, setS] = useState<number | null>(null), id = useId(), R = 145, r = 88, C = 150, P = (g: number, q: number) => `${C + q * Math.sin(g)} ${C - q * Math.cos(g)}`; let g = 0
  const arcos = l.map(x => { const a = g, b = g + x.pct / 100 * Math.PI * 2; g = b; const f = Math.min(b, a + Math.PI * 2 - .0001), G = f - a > Math.PI ? 1 : 0, m = (a + f) / 2; return { m, fino: `M${P(a + .018, r - 7)}A${r - 7} ${r - 7} 0 ${G} 1 ${P(Math.max(a + .019, f - .018), r - 7)}`, d: `M${P(a, R)}A${R} ${R} 0 ${G} 1 ${P(f, R)}L${P(f, r)}A${r} ${r} 0 ${G} 0 ${P(a, r)}Z`, tx: C + (R + r) / 2 * Math.sin(m), ty: C - (R + r) / 2 * Math.cos(m) } }), v = s != null ? l[s] : null
  return <div className="pzc"><div className="pz"><svg viewBox="-8 -8 316 316" role="img" aria-label={'Despesas por categoria. ' + l.map(x => `${x.nome}: ${pct(x.pct)}`).join('; ')} onMouseLeave={() => setS(null)}>
    <mask id={id}><motion.circle cx={C} cy={C} r={R / 2 + 8} fill="none" stroke="#fff" strokeWidth={R + 18} transform={`rotate(-90 ${C} ${C})`} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: .8, ease: [.4, 0, .2, 1] }} /></mask>
    <g mask={`url(#${id})`}>{l.map((x, i) => <motion.g key={x.nome} animate={{ x: s === i ? 9 * Math.sin(arcos[i].m) : 0, y: s === i ? -9 * Math.cos(arcos[i].m) : 0 }} transition={{ type: 'spring', stiffness: 420, damping: 18 }}><path d={arcos[i].d} fill={x.cor} stroke="var(--papel)" strokeWidth={l.length > 1 ? 2.5 : 0} opacity={s == null || s === i ? 1 : .55} onMouseEnter={() => setS(i)} onClick={() => setS(s === i ? null : i)} />{x.pct >= 6.5 && <text className="f" x={arcos[i].tx} y={arcos[i].ty + 5} textAnchor="middle" fill={sobre(x.cor)}>{pct(x.pct)}</text>}<path d={arcos[i].fino} fill="none" stroke={x.cor} strokeWidth="4" opacity={s === i ? 1 : .3} pointerEvents="none" /></motion.g>)}</g>
    <text className="c1" x={C} y={C + 3} textAnchor="middle">{moeda(v ? v.valor : tot)}</text><text className="c2" x={C} y={C + 24} textAnchor="middle">{v ? (v.nome.length > 22 ? v.nome.slice(0, 21) + '…' : v.nome) : 'Total'}</text></svg>
    <table><tbody>{l.map((x, i) => <tr key={x.nome} className={s === i ? 'on' : ''} onMouseEnter={() => setS(i)} onMouseLeave={() => setS(null)}><td><button disabled={!escolher || x.nome === 'Outros'} title={escolher && x.nome !== 'Outros' ? 'Ver os lançamentos' : undefined} onClick={() => escolher?.(x.nome)}><i className="q" style={{ background: x.cor }} />{x.nome}</button></td><td className="d">{moeda(x.valor)}</td><td className="d pc">{pct(x.pct)}</td></tr>)}</tbody></table></div></div>
}
export type MesCat = { mes: string; receita: number; custo: number; liquida: number; margem?: number | null; cats: { nome: string; valor: number }[] }
export function empilhar(dados: MesCat[], max = 8) {
  const t = new Map<string, number>(); for (const d of dados) for (const c of d.cats) t.set(c.nome, (t.get(c.nome) ?? 0) + c.valor)
  const ord = [...t].sort((a, b) => b[1] - a[1]).map(x => x[0]), vis = ord.length > max ? ord.slice(0, max - 1) : ord, nomes = ord.length > max ? [...vis, 'Outros'] : vis
  return { nomes, linhas: dados.map(d => ({ ...d, p: nomes.map(n => ({ nome: n, cor: corDe(n), valor: n === 'Outros' ? d.cats.filter(c => !vis.includes(c.nome)).reduce((a, c) => a + c.valor, 0) : d.cats.find(c => c.nome === n)?.valor ?? 0 })) })) }
}
export function Barras({ itens, f = moeda, max = 6 }: { itens: { nome: string; valor: number }[]; f?: (n: number) => string; max?: number }) {
  const l = itens.length > max ? [...itens.slice(0, max - 1), { nome: 'Outros', valor: itens.slice(max - 1).reduce((a, x) => a + x.valor, 0) }] : itens, M = Math.max(...l.map(x => x.valor), 1)
  return <div className="bh">{l.map((x, i) => <div key={x.nome}><div className="t"><span>{x.nome}</span><b>{f(x.valor)}</b></div><div className="tr"><motion.i initial={{ width: 0 }} animate={{ width: `${x.valor / M * 100}%` }} transition={{ duration: .5, delay: i * .04, ease: [.2, .8, .2, 1] }} /></div></div>)}</div>
}
export function LinhaG({ pontos, un }: { pontos: { x: string; r: string; v: number }[]; un: string }) {
  const [ref, w] = useLargura(), [s, setS] = useState<number | null>(null), H = 200, e = 50, b = 24, t = 12, max = teto(Math.max(...pontos.map(p => p.v))), n = pontos.length, X = (i: number) => n < 2 ? e + (w - e) / 2 : e + 6 + (w - e - 12) * i / (n - 1), y = (v: number) => t + (H - t - b) * (1 - v / max), d = pontos.map((p, i) => `${i ? 'L' : 'M'}${X(i)} ${y(p.v)}`).join('')
  return <div className="gr" ref={ref} onMouseLeave={() => setS(null)}><svg height={H} role="img" aria-label={pontos.map(p => `${p.r}: ${comUn(p.v, un, 0, 1)}`).join('; ')} onPointerMove={ev => { const r = ev.currentTarget.getBoundingClientRect(); setS(Math.max(0, Math.min(n - 1, Math.round((ev.clientX - r.left - e - 6) / Math.max(1, w - e - 12) * (n - 1))))) }}>
    {[0, .5, 1].map(k => <g key={k}><line x1={e} x2={w} y1={y(max * k)} y2={y(max * k)} stroke="#e6ebe7" /><text x={e - 8} y={y(max * k) + 4} textAnchor="end">{curto(max * k)}</text></g>)}
    <motion.path d={d} fill="none" stroke={COR.receita} strokeWidth="2" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: .8 }} />
    {n < 2 && <circle cx={X(0)} cy={y(pontos[0].v)} r="5" fill={COR.receita} />}{[0, n - 1].filter((v, i, a) => a.indexOf(v) === i).map(i => <text key={i} x={X(i)} y={H - 5} textAnchor={n < 2 ? 'middle' : i ? 'end' : 'start'}>{pontos[i].x}</text>)}
    {s != null && <><line x1={X(s)} x2={X(s)} y1={t} y2={H - b} stroke="#a3aea6" /><circle cx={X(s)} cy={y(pontos[s].v)} r="5" fill={COR.receita} stroke="#fff" strokeWidth="2" /></>}<rect width={w} height={H} fill="transparent" />
  </svg>{s != null && <div className="dica num" style={{ left: Math.min(Math.max(X(s), 70), w - 70), top: y(pontos[s].v) - 10 }}>{pontos[s].r}: <b>{comUn(pontos[s].v, un, 0, 1)}</b></div>}</div>
}
type Cel = { a: Linha; x: number; y: number; w: number; h: number }
export function repartir(areas: Linha[], W: number, H: number): Cel[] {
  const s = [...areas].sort((a, b) => b.area_ha - a.area_ha), tot = s.reduce((a, x) => a + Number(x.area_ha), 0), k = W * H / tot, out: Cel[] = []; let x = 0, y = 0, w = W, h = H, i = 0
  while (i < s.length) { const lado = Math.min(w, h); let fila: Linha[] = [], melhor = Infinity
    for (let j = i; j < s.length; j++) { const f = s.slice(i, j + 1), sm = f.reduce((a, q) => a + q.area_ha * k, 0), pior = Math.max(...f.map(q => { const r = (q.area_ha * k) * lado * lado / (sm * sm); return Math.max(r, 1 / r) })); if (pior > melhor) break; melhor = pior; fila = f }
    const sm = fila.reduce((a, q) => a + q.area_ha * k, 0), g = sm / lado; let p = 0
    for (const q of fila) { const c = q.area_ha * k / g; out.push(w >= h ? { a: q, x, y: y + p, w: g, h: c } : { a: q, x: x + p, y, w: c, h: g }); p += c }
    if (w >= h) { x += g; w -= g } else { y += g; h -= g } i += fila.length }
  return out
}
