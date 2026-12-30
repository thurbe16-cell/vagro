import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, animate, motion, useReducedMotion, type AnimationPlaybackControls } from 'motion/react'
import type { Fatia } from '../lib/cores'
import { corDe, fatias, sobre } from '../lib/cores'
import type { Periodo } from '../lib/calculos'
import { mesCurto, moeda, num, pct } from '../lib/formato'
import { curto, empilhar, teto, type MesCat } from './graficos'
import { Rolos, useLargura, Variacao } from './pecas'
const TAU = Math.PI * 2, mod = (a: number) => ((a % TAU) + TAU) % TAU
/** Interpola as fatias quando o período muda: a pizza se rearranja em vez de piscar. */
function useVivas(alvo: Fatia[]) {
  const de = useRef<Fatia[]>(alvo.map(x => ({ ...x, pct: 0.0001 }))), [l, setL] = useState(alvo), chave = alvo.map(x => x.nome + x.valor).join(), parado = useReducedMotion()
  useEffect(() => { const a = de.current; if (parado) { de.current = alvo; setL(alvo); return }
    const c = animate(0, 1, { duration: .65, ease: [.3, .7, .2, 1], onUpdate: t => { const n = alvo.map(x => { const y = a.find(q => q.nome === x.nome); return { ...x, pct: (y?.pct ?? 0) * (1 - t) + x.pct * t } }), s = n.reduce((q, x) => q + x.pct, 0) || 1; de.current = t === 1 ? alvo : n.map(x => ({ ...x, pct: x.pct / s * 100 })); setL(de.current) } }); return () => c.stop() }, [chave])
  return l
}
/** O nome fica do lado de fora, encostado na fatia, e quebra em duas linhas quando é comprido. */
function Nome({ n, x, y, m, some }: { n: string; x: number; y: number; m: number; some: boolean }) {
  const ps = n.split(' '), l = n.length > 13 && ps.length > 1 ? (() => { let k = 1, melhor = 99; for (let i = 1; i < ps.length; i++) { const t = Math.max(ps.slice(0, i).join(' ').length, ps.slice(i).join(' ').length); if (t < melhor) { melhor = t; k = i } } return [ps.slice(0, k).join(' '), ps.slice(k).join(' ')] })() : [n], sx = Math.sin(m), cy = -Math.cos(m)
  return <text className="fora" x={x} textAnchor={sx > .3 ? 'start' : sx < -.3 ? 'end' : 'middle'} opacity={some ? 0 : 1}>{l.map((t, i) => <tspan key={i} x={x} y={y + 6 + i * 18 + (cy < -.3 ? -(l.length - 1) * 18 : cy > .3 ? 8 : -(l.length - 1) * 9)}>{t}</tspan>)}</text>
}
/** A pizza das despesas. Gira com o dedo ou o mouse e para na despesa que estiver no marcador. */
export function Roda({ itens, antes, serie, abrir }: { itens: { nome: string; valor: number }[]; antes: { nome: string; valor: number }[]; serie: { mes: string; v: (n: string) => number }[]; abrir: (n: string) => void }) {
  const alvo = useMemo(() => fatias(itens), [itens]), l = useVivas(alvo), tot = itens.reduce((a, x) => a + x.valor, 0), [ref, w] = useLargura(), lado = w > 760, marca = lado ? Math.PI / 2 : Math.PI
  const [sel, setSel] = useState(0), [giro, setG] = useState(0), g = useRef(0), an = useRef<AnimationPlaybackControls | undefined>(undefined), pega = useRef<{ a: number; g: number; t: number; v: number; andou: number } | null>(null), svg = useRef<SVGSVGElement>(null), parado = useReducedMotion()
  const meio = (i: number, x = alvo) => { let a = 0; for (let k = 0; k < i; k++) a += x[k].pct; return (a + x[i].pct / 2) / 100 * TAU }
  const poe = (v: number) => { g.current = v; setG(v) }
  const vaiPara = (destino: number, vel = 0) => { an.current?.stop(); if (parado) return poe(destino); an.current = animate(g.current, destino, { type: 'spring', stiffness: 95, damping: 17, velocity: vel, onUpdate: poe }) }
  const escolhe = (i: number, vel = 0, perto = g.current) => { const d = marca - meio(i), k = Math.round((perto - d) / TAU); setSel(i); vaiPara(d + k * TAU, vel) }
  const noMarcador = (v: number) => { const a = mod(marca - v); let s = 0; for (let i = 0; i < alvo.length; i++) { s += alvo[i].pct / 100 * TAU; if (a <= s) return i } return 0 }
  const chave = alvo.map(x => x.nome).join() + tot + lado, nome = useRef(''); useEffect(() => { if (!alvo.length) return; const i = Math.max(0, alvo.findIndex(x => x.nome === nome.current)); if (!nome.current && !parado) poe(marca - meio(i) - 2.4); escolhe(i) }, [chave]); useEffect(() => { nome.current = alvo[sel]?.nome ?? '' }, [sel])
  const ang = (e: React.PointerEvent) => { const r = svg.current!.getBoundingClientRect(); return Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height / 2)) }
  if (!alvo.length) return null
  const R = 236, r0 = 148, C = 250, P = (a: number, q: number) => `${C + q * Math.sin(a)} ${C - q * Math.cos(a)}`, s = alvo[Math.min(sel, alvo.length - 1)], ant = antes.find(x => x.nome === s.nome)?.valor ?? null, M = Math.max(1, ...serie.map(x => x.v(s.nome))); let ac = giro
  const arcos = l.map(x => { const a = ac, b = ac + x.pct / 100 * TAU; ac = b; const f = Math.min(b, a + TAU - .0004), G = f - a > Math.PI ? 1 : 0; const arco = (q: number) => `M${P(a + .012, q)}A${q} ${q} 0 ${G} 1 ${P(Math.max(a + .013, f - .012), q)}`; return { x, m: (a + f) / 2, fino: arco(r0 - 11), fora: arco(R + 9), d: `M${P(a, R)}A${R} ${R} 0 ${G} 1 ${P(f, R)}L${P(f, r0)}A${r0} ${r0} 0 ${G} 0 ${P(a, r0)}Z` } })
  return <div ref={ref} className={'roda' + (lado ? ' lado-a' : '')}>
    <div className="roda-g"><svg ref={svg} viewBox={lado ? '-72 -30 632 560' : '0 0 500 500'} role="img" aria-label={'Despesas por categoria. ' + alvo.map(x => `${x.nome}: ${pct(x.pct)}`).join('; ')}
      onPointerDown={e => { an.current?.stop(); pega.current = { a: ang(e), g: g.current, t: e.timeStamp, v: 0, andou: 0 } }}
      onPointerMove={e => { const q = pega.current; if (!q) return; let d = ang(e) - q.a; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; q.andou += Math.abs(d); if (q.andou > .03 && !svg.current!.hasPointerCapture(e.pointerId)) svg.current!.setPointerCapture(e.pointerId); const dt = Math.max(1, e.timeStamp - q.t); q.v = q.v * .6 + d / dt * 1000 * .4; q.a = ang(e); q.t = e.timeStamp; poe(g.current + d); const i = noMarcador(g.current); if (i !== sel) { setSel(i); navigator.vibrate?.(6) } }}
      onPointerUp={() => { const q = pega.current; pega.current = null; if (q && q.andou > .03) { const fim = g.current + q.v * .28; escolhe(noMarcador(fim), q.v, fim) } }} onPointerCancel={() => { pega.current = null; escolhe(sel) }}>
      {arcos.map(({ x, m, d, fino, fora }, i) => { const on = i === sel; return <motion.g key={x.nome} initial={false} animate={{ scale: on ? 1.02 : 1 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }} style={{ transformOrigin: '250px 250px', transformBox: 'view-box' as any }}><path d={d} fill={x.cor} stroke="var(--papel)" strokeWidth={l.length > 1 ? 3 : 0} onClick={() => { if (!pega.current || pega.current.andou <= .03) escolhe(i) }} />{x.pct >= 5.5 && <text x={C + (R + r0) / 2 * Math.sin(m)} y={C - (R + r0) / 2 * Math.cos(m) + 6} textAnchor="middle" fill={sobre(x.cor)}>{pct(x.pct)}</text>}
        <path d={fino} fill="none" stroke={x.cor} strokeWidth="6" opacity={on ? 1 : .3} style={{ transition: 'opacity .25s' }} pointerEvents="none" /><path d={fora} fill="none" stroke={x.cor} strokeWidth="4" opacity={on ? 1 : 0} style={{ transition: 'opacity .25s' }} pointerEvents="none" />
        {lado && x.pct >= 4 && <Nome n={x.nome} x={C + (R + 20) * Math.sin(m)} y={C - (R + 20) * Math.cos(m)} m={m} some={on} />}</motion.g> })}
      <text className="t1" x={C} y={C + 6} textAnchor="middle">{moeda(tot)}</text><text className="t2" x={C} y={C + 32} textAnchor="middle">em despesas</text></svg></div>
    <div className="roda-d" aria-live="polite"><AnimatePresence mode="popLayout" initial={false}><motion.div key={s.nome} initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -26 }} transition={{ duration: .26, ease: [.2, .8, .2, 1] }}><h2><i style={{ background: s.cor }} />{s.nome}</h2></motion.div></AnimatePresence>
      <Rolos texto={moeda(s.valor)} /><p className="suave">{pct(s.pct)} das despesas{ant ? <>, <Variacao inverso v={(s.valor - ant) / ant * 100} /> ante o período anterior</> : antes.length ? ', sem gasto no período anterior' : ''}</p>
      {s.nome !== 'Outros' && <div className="serie" aria-hidden="true">{serie.map(x => <span key={x.mes}><b><motion.i initial={false} animate={{ height: `${Math.max(x.v(s.nome) ? 4 : 0, x.v(s.nome) / M * 100)}%`, backgroundColor: s.cor }} transition={{ type: 'spring', stiffness: 210, damping: 24 }} /></b>{x.mes.slice(0, 3)}</span>)}</div>}
      {s.nome !== 'Outros' && <button className="elo" onClick={() => abrir(s.nome)}>Ver lançamentos</button>}</div>
    <ul className="roda-l">{alvo.map((x, i) => <li key={x.nome}><button aria-pressed={i === sel} onClick={() => escolhe(i)}><i style={{ background: x.cor }} /><span>{x.nome}</span><b>{moeda(x.valor)}</b><em>{pct(x.pct)}</em></button></li>)}</ul></div>
}
/** Os últimos 12 meses são o gráfico e também o seletor: toque em um mês ou arraste para escolher vários. */
export function Meses({ dados, p, mudar }: { dados: (MesCat & { p: Periodo })[]; p: Periodo; mudar: (p: Periodo) => void }) {
  const { linhas } = useMemo(() => empilhar(dados), [dados]), M = teto(Math.max(1, ...dados.map(d => Math.max(d.receita, d.custo)))), ini = useRef<number | null>(null), ref = useRef<HTMLDivElement>(null), dentro = (d: { p: Periodo }) => d.p.de >= p.de && d.p.ate <= p.ate
  const i = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return Math.max(0, Math.min(dados.length - 1, Math.floor((e.clientX - r.left) / r.width * dados.length))) }, faixa = (a: number, b: number) => { const de = dados[Math.min(a, b)].p.de, ate = dados[Math.max(a, b)].p.ate; if (de !== p.de || ate !== p.ate) mudar({ de, ate }) }
  return <div className="meses-f"><p className="meses-t"><b>Mês a mês</b><span><i />despesas, nas cores da pizza</span><span><u />receita</span></p><div className="meses-g" aria-hidden="true">{[1, .5, 0].map(k => <span key={k}>{curto(M * k)}</span>)}</div><div className="meses" ref={ref} onPointerDown={e => { ini.current = i(e) }} onPointerMove={e => { if (ini.current != null && e.buttons) { const k = i(e); if (k !== ini.current) faixa(ini.current, k) } }} onPointerUp={e => { if (ini.current != null) faixa(ini.current, i(e)); ini.current = null }} onPointerLeave={() => { ini.current = null }}>
    {linhas.map((d, k) => { const on = dentro(dados[k]); return <button key={d.mes} aria-pressed={on} aria-label={`${d.mes}: receita ${moeda(d.receita)}, despesas ${moeda(d.custo)}`} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); mudar(dados[k].p) } }}><span className="pilha-m">{d.receita > 0 && <motion.u initial={{ bottom: 0 }} animate={{ bottom: `${d.receita / M * 100}%` }} transition={{ type: 'spring', stiffness: 130, damping: 18, delay: k * .03 }} />}<motion.span initial={{ height: 0 }} animate={{ height: `${d.custo / M * 100}%` }} transition={{ type: 'spring', stiffness: 130, damping: 19, delay: k * .03 }}>{[...d.p].reverse().map(q => q.valor > 0 && <i key={q.nome} style={{ backgroundColor: q.cor, flexGrow: q.valor }} />)}</motion.span></span><small>{d.mes.slice(0, 3)}<span>{d.mes.slice(3)}</span></small></button> })}</div></div>
}
/** Uma faixa só: quanto da receita foi gasto e quanto sobrou. O detalhe das despesas fica na pizza. */
export function Sobra({ receita, custo }: { receita: number; custo: number }) {
  const s = receita - custo, base = Math.max(receita, custo, 1), menor = Math.min(receita, custo), [ref, w] = useLargura(), T = { duration: .7, ease: [.3, .7, .2, 1] as const }, larg = Math.abs(s) / base * 100, cabe = larg / 100 * w > 150
  return <div className="sobra" ref={ref} role="img" aria-label={`Receita ${moeda(receita)}, despesas ${moeda(custo)}, ${s < 0 ? 'faltaram' : 'sobraram'} ${moeda(Math.abs(s))}`}><div className="sobra-b"><motion.i initial={{ width: 0 }} whileInView={{ width: `${menor / base * 100}%` }} viewport={{ once: true }} animate={{ width: `${menor / base * 100}%` }} transition={T}>{s < 0 ? 'Entrou' : 'Gastou'} <b>{moeda(menor)}</b></motion.i><motion.i className={s < 0 ? 'falta' : 'fica'} initial={{ width: 0 }} whileInView={{ width: `${larg}%` }} viewport={{ once: true }} animate={{ width: `${larg}%` }} transition={{ ...T, delay: .15 }}>{cabe && <>{s < 0 ? 'Faltou' : 'Sobrou'} <b>{moeda(Math.abs(s))}</b></>}</motion.i></div></div>
}
export { corDe, mesCurto, num }
