import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, animate, motion, useReducedMotion } from 'motion/react'
import { ArrowDown, ArrowUp, X } from '@phosphor-icons/react'
import { pct } from '../lib/formato'
export const mola = { type: 'spring', stiffness: 380, damping: 34 } as const
export function Gaveta({ aberta, titulo, fechar, children, rodape, larga }: { aberta: boolean; titulo: string; fechar: () => void; children: ReactNode; rodape?: ReactNode; larga?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), id = useId(), f = useRef(fechar); f.current = fechar
  useEffect(() => { if (!aberta) return
    const antes = document.activeElement as HTMLElement, tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') f.current()
      if (e.key === 'Tab' && ref.current) { const a = [...ref.current.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,textarea,a[href]')].filter(x => x.offsetParent); if (!a.length) return
        if (e.shiftKey && document.activeElement === a[0]) { e.preventDefault(); a.at(-1)!.focus() } else if (!e.shiftKey && document.activeElement === a.at(-1)) { e.preventDefault(); a[0].focus() } } }
    document.addEventListener('keydown', tecla); document.body.style.overflow = 'hidden'
    setTimeout(() => { if (!ref.current?.contains(document.activeElement)) (ref.current?.querySelector<HTMLElement>('.corpo input,.corpo select') ?? ref.current)?.focus({ preventScroll: true }) }, 60)
    return () => { document.removeEventListener('keydown', tecla); document.body.style.overflow = ''; antes?.focus?.() } }, [aberta])
  return <AnimatePresence>{aberta && <>
    <motion.div className="veu" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => f.current()} />
    <motion.div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id} className={'gaveta' + (larga ? ' larga' : '')} initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={mola}>
      <header><h2 id={id}>{titulo}</h2><button className="ic" aria-label="Fechar" onClick={() => f.current()}><X size={22} /></button></header>
      <div className="corpo">{children}</div>{rodape && <footer>{rodape}</footer>}
    </motion.div></>}</AnimatePresence>
}
export function Contagem({ v, f }: { v: number; f: (n: number) => string }) {
  const r = useRef<HTMLSpanElement>(null), de = useRef(0), parado = useReducedMotion()
  useEffect(() => { if (parado) { r.current!.textContent = f(v); de.current = v; return }
    const a = animate(de.current, v, { duration: .7, ease: [.2, .8, .2, 1], onUpdate: x => { de.current = x; if (r.current) r.current.textContent = f(x) } }); return () => a.stop() }, [v, parado])
  return <span ref={r}>{f(v)}</span>
}
export const Variacao = ({ v, inverso, claro }: { v: number | null; inverso?: boolean; claro?: boolean }) => { if (v == null || Math.abs(v) < .05) return null
  const bom = (v > 0) !== !!inverso; return <span className={'var peq num ' + (claro ? '' : bom ? 'bom' : 'grave')} style={claro ? { color: bom ? 'var(--realce)' : 'var(--alerta)' } : undefined}>{v > 0 ? <ArrowUp size={14} weight="bold" /> : <ArrowDown size={14} weight="bold" />}{pct(Math.abs(v))}</span> }
export const Fatos = ({ itens }: { itens: { r: string; v: string; a?: ReactNode }[] }) => <div className="fatos">{itens.map(i => <div key={i.r}><small>{i.r}</small><b>{i.v}</b>{i.a && <small>{i.a}</small>}</div>)}</div>
export const Linhas = ({ itens }: { itens: [string, string, string?][] }) => <div className="linhas">{itens.map(([r, v, a]) => <div key={r}><span>{r}{a && <small>{a}</small>}</span><b>{v}</b></div>)}</div>
export function Abas({ abas, atual, ir }: { abas: { id: string; r: string }[]; atual: string; ir: (id: string) => void }) {
  return <div className="abas" role="tablist">{abas.map(a => <button key={a.id} role="tab" aria-selected={a.id === atual} onClick={() => ir(a.id)}>{a.r}{a.id === atual && <motion.i layoutId="aba" transition={mola} />}</button>)}</div>
}
export const Chave = ({ v, mudar, children }: { v: boolean; mudar: (v: boolean) => void; children: ReactNode }) => <button type="button" className="chave" role="switch" aria-checked={v} onClick={() => mudar(!v)}><i /><span>{children}</span></button>
export function Confirmar({ texto, sim, aoSim, nao }: { texto: string; sim: string; aoSim: () => void; nao: () => void }) { return <motion.div className="nota aviso" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} style={{ margin: 0, width: '100%' }} role="alert"><p style={{ marginBottom: 10 }}>{texto}</p><button className="bt s c x" onClick={aoSim}>{sim}</button> <button className="bt s c" onClick={nao}>Voltar</button></motion.div> }
export function useLargura() { const [el, setEl] = useState<HTMLDivElement | null>(null), [w, setW] = useState(600)
  useEffect(() => { if (!el) return; const o = new ResizeObserver(e => { const n = e[0].contentRect.width; if (n > 60) setW(n) }); o.observe(el); return () => o.disconnect() }, [el]); return [setEl, w] as const }
/** contador de rolos */
export function Rolos({ texto }: { texto: string }) {
  return <span className="rolos" aria-label={texto}>{[...texto].map((c, i) => /\d/.test(c) ? <span key={texto.length - i} className="rolo" aria-hidden="true"><motion.span initial={{ y: 0 }} animate={{ y: `${-+c * 10}%` }} transition={{ type: 'spring', stiffness: 70, damping: 15, delay: (texto.length - i) * .05 }}>{'0123456789'.split('').map(d => <i key={d}>{d}</i>)}</motion.span></span> : <span key={texto.length - i} aria-hidden="true">{c}</span>)}</span>
}
