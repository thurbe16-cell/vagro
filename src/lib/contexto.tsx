import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { mensagem, type Banco, type Linha } from './banco'
import type { Dados, Periodo } from './calculos'
import { E, TABELAS_FAZENDA } from './entidades'
import { fimDoMes, hoje, iso } from './formato'
export type Passo = { d: string; r: string; v: string }
export type Aviso = { id: number; texto: string; erro?: boolean; passos?: Passo[]; acao?: { r: string; f: () => void } }
export type FormAberto = { ent: string; registro?: Linha; iniciais?: Linha; seq: number } | null
type Ctx = { banco: Banco; perfil: Linha; edita: boolean; admin: boolean; D: Dados; lixo: Linha[]; fazenda: Linha | null; trocar: (id: string) => void; carregando: boolean; periodo: Periodo; setPeriodo: (p: Periodo) => void
  recarregar: () => Promise<void>; fazer: (f: () => Promise<void>, ok?: string, desfazer?: () => Promise<void>, passos?: Passo[]) => Promise<string | null>; avisar: (t: string, x?: Partial<Aviso>) => void; avisos: Aviso[]; fecharAviso: (i: number) => void
  form: FormAberto; abrir: (ent: string, registro?: Linha, iniciais?: Linha) => void; fecharForm: () => void; rota: string; ir: (r: string) => void; sair: () => void; tema: Tema; setTema: (t: Tema) => void }
const C = createContext<Ctx>(null!)
export const useApp = () => useContext(C)
const guarda = { ler: (k: string) => { try { return localStorage.getItem('vagro.' + k) } catch { return null } }, por: (k: string, v: string) => { try { localStorage.setItem('vagro.' + k, v) } catch { /* sem armazenamento */ } } }
const vazio = (): Dados => Object.fromEntries(['produtores', 'propriedades', 'perfis', ...TABELAS_FAZENDA].map(t => [t, []])) as any
export function Provedor({ banco, perfil, aoSair, children }: { banco: Banco; perfil: Linha; aoSair: () => void; children: ReactNode }) {
  const [D, setD] = useState<Dados>(vazio), [lixo, setLixo] = useState<Linha[]>([]), [fid, setFid] = useState(guarda.ler('fazenda') ?? ''), [carregando, setC] = useState(true)
  const h = hoje(), [periodo, setPeriodo] = useState<Periodo>({ de: h.slice(0, 7) + '-01', ate: fimDoMes(h) })
  const [avisos, setA] = useState<Aviso[]>([]), [form, setForm] = useState<FormAberto>(null), [rota, setRota] = useState(location.hash.slice(1) || 'painel'), [tema, setT] = useState<Tema>(temaSalvo), setTema = useCallback((t: Tema) => { aplicaTema(t); setT(t) }, []), vez = useRef(0), cont = useRef(0)
  const fecharAviso = useCallback((i: number) => setA(a => a.filter(x => x.id !== i)), [])
  const avisar = useCallback((texto: string, x: Partial<Aviso> = {}) => { const id = ++cont.current; setA(a => [...a.slice(-2), { id, texto, ...x }]); setTimeout(() => fecharAviso(id), x.passos ? 6500 : x.acao || x.erro ? 8000 : 3500) }, [fecharAviso])
  const recarregar = useCallback(async () => {
    const minha = ++vez.current
    try {
      const [produtores, propriedades, perfis] = await Promise.all(['produtores', 'propriedades', 'perfis'].map(t => banco.listar(t)))
      const vivas = propriedades.filter(x => !x.excluido_em).sort((a, b) => a.nome.localeCompare(b.nome)), faz = vivas.find(x => x.id === fid) ?? vivas[0]
      const tabs = faz ? await Promise.all(TABELAS_FAZENDA.map(t => banco.listar(t, { propriedade_id: faz.id }, E[t]?.porData ? 'data' : 'criado_em'))) : TABELAS_FAZENDA.map(() => [])
      if (minha !== vez.current) return
      const n = vazio(), l: Linha[] = []
      const por = (t: string, xs: Linha[]) => { n[t] = xs.filter(x => !x.excluido_em); if (E[t]) for (const x of xs) if (x.excluido_em && !x.origem_tabela) l.push({ ...x, _t: t }) }
      por('produtores', produtores.sort((a, b) => a.nome.localeCompare(b.nome))); por('propriedades', propriedades); n.propriedades = vivas; n.perfis = perfis
      TABELAS_FAZENDA.forEach((t, i) => por(t, tabs[i]))
      for (const t of ['areas', 'estoque_itens', 'lotes', 'maquinas']) n[t].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }))
      n.fazenda = faz ?? null; setD(n); setLixo(l.sort((a, b) => a.excluido_em < b.excluido_em ? 1 : -1))
    } catch (e) { avisar(mensagem(e), { erro: true }) } finally { if (minha === vez.current) setC(false) }
  }, [banco, fid, avisar])
  useEffect(() => { recarregar() }, [recarregar])
  useEffect(() => { const f = () => setRota(location.hash.slice(1) || 'painel'); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  useEffect(() => { const f = () => { if (document.visibilityState === 'visible') recarregar() }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [recarregar])
  const ir = useCallback((r: string) => { location.hash = r; setRota(r); scrollTo(0, 0) }, [])
  const trocar = useCallback((id: string) => { guarda.por('fazenda', id); setC(true); setFid(id) }, [])
  const fazer: Ctx['fazer'] = useCallback(async (f, ok, desfazer, passos) => {
    try { await f(); await recarregar(); if (ok) avisar(ok, desfazer ? { acao: { r: 'Desfazer', f: async () => { try { await desfazer(); await recarregar(); avisar('Restaurado') } catch (e) { avisar(mensagem(e), { erro: true }) } } } } : passos?.length ? { passos } : {}); return null } catch (e) { return mensagem(e) }
  }, [recarregar, avisar])
  const admin = perfil.papel === 'admin'
  const v = useMemo<Ctx>(() => ({ banco, perfil: D.perfis.find(x => x.id === perfil.id) ?? perfil, admin, edita: perfil.papel !== 'leitura', D, lixo, fazenda: D.fazenda, trocar, carregando, periodo, setPeriodo, recarregar, fazer, avisar, avisos, fecharAviso, form,
    abrir: (ent, registro, iniciais) => setForm({ ent, registro, iniciais, seq: ++cont.current }), fecharForm: () => setForm(null), rota, ir, sair: aoSair, tema, setTema }), [banco, perfil, admin, D, lixo, trocar, carregando, periodo, recarregar, fazer, avisar, avisos, fecharAviso, form, rota, ir, aoSair, tema, setTema])
  return <C.Provider value={v}>{children}</C.Provider>
}
export type Tema = 'verde' | 'claro'
export const temaSalvo = (): Tema => guarda.ler('tema') === 'claro' ? 'claro' : 'verde'
export function aplicaTema(t: Tema) { document.documentElement.dataset.tema = t; document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'claro' ? '#ffffff' : '#0d2a1e'); guarda.por('tema', t) }
export const periodos = () => { const h = new Date(), a = h.getFullYear(), m = h.getMonth(), i = (y: number, mm: number, d = 1) => iso(new Date(y, mm, d)); return [
  { r: 'Este mês', de: i(a, m), ate: i(a, m + 1, 0) }, { r: 'Mês passado', de: i(a, m - 1), ate: i(a, m, 0) }, { r: 'Últimos 3 meses', de: i(a, m - 2), ate: i(a, m + 1, 0) }, { r: 'Últimos 6 meses', de: i(a, m - 5), ate: i(a, m + 1, 0) }, { r: `Ano de ${a}`, de: i(a, 0), ate: i(a, 12, 0) }, { r: `Ano de ${a - 1}`, de: i(a - 1, 0), ate: i(a - 1, 12, 0) }] }
export async function baixar(nome: string, dados: Blob): Promise<boolean> {
  const cl = (window as any).claude
  if (cl?.use) { const d = await cl.use('downloads'); if (!d) return false; await d.save({ filename: nome, data: dados }); return true }
  const u = URL.createObjectURL(dados), a = document.createElement('a'); a.href = u; a.download = nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); return true
}
export const csv = (cab: string[], linhas: (string | number)[][]) => new Blob(['\ufeff' + [cab, ...linhas].map(l => l.map(c => { let s = String(c ?? ''); if (/^[=+\-@\t]/.test(s) && !/^-?[\d.,]+$/.test(s)) s = "'" + s; return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
