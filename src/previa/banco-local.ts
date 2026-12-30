import { PGlite } from '@electric-sql/pglite'
import wasmUrl from '@electric-sql/pglite/pglite.wasm?url'
import initUrl from '@electric-sql/pglite/initdb.wasm?url'
import estrutura from '../../supabase/migrations/001_vagro.sql?raw'
import copia from '../../supabase/migrations/002_copia_semanal.sql?raw'
import base from '../../testes/auth-local.sql?raw'
import demo from './demo.sql?raw'
import type { Banco, Linha } from '../lib/banco'
/** Mesmo banco e mesmas regras do sistema real, rodando dentro do navegador, só para a prévia e os testes. */
export async function abrir(): Promise<Banco> {
  const mod = (u: string) => fetch(u).then(r => r.arrayBuffer()).then(x => WebAssembly.compile(x)), [pgliteWasmModule, initdbWasmModule, fsBundle] = await Promise.all([mod(wasmUrl), mod(initUrl), import('./dados-pg.js').then(m => new Blob([Uint8Array.from(atob((m as any).default), c => c.charCodeAt(0))]))]), db = new PGlite({ pgliteWasmModule, initdbWasmModule, fsBundle })
  await db.exec(base); await db.exec(estrutura); await db.exec(copia)
  await db.exec(`select privado.novo_codigo('demonstracao@vagro.app','admin'); update privado.acessos_permitidos set aberto_ate=now()+interval '1 minute'; insert into auth.users(id,email,raw_user_meta_data) values('00000000-0000-4000-8000-000000000001','demonstracao@vagro.app','{"nome":"Consultor (demonstração)"}'); select set_config('request.jwt.sub','00000000-0000-4000-8000-000000000001',false); set role authenticated;`)
  if (!new URLSearchParams(location.search).has('vazio')) await db.exec(demo)
  let dentro = true, sair = () => {}
  const limpar = (l: Linha) => { for (const k in l) { const v = l[k]; if (v instanceof Date) l[k] = /^(data|data_inicial|prazo|vencimento|pago_em|plantio|colheita_prevista|validade|revisao_data|concluida_em|de|ate)$/.test(k) ? v.toISOString().slice(0, 10) : v.toISOString() } return l }, id = (s: string) => '"' + s.replace(/"/g, '') + '"'
  const q = async (s: string, p: any[] = []) => (await db.query<Linha>(s, p)).rows.map(limpar)
  return { previa: true, sessao: async () => dentro ? { id: '00000000-0000-4000-8000-000000000001', email: 'demonstracao@vagro.app' } : null, aoSair: f => { sair = f }, entrar: async () => { dentro = true }, ativar: async () => { dentro = true }, sair: async () => { dentro = false; sair() }, trocarSenha: async () => { throw new Error('A prévia não tem senha.') },
    listar: (t, f = {}, o = 'criado_em', n) => { const k = Object.keys(f); return q(`select * from ${id(t)} ${k.length ? 'where ' + k.map((x, i) => `${id(x)}=$${i + 1}`).join(' and ') : ''} order by ${id(o)} desc ${n && n < Infinity ? 'limit ' + n : ''}`, k.map(x => f[x])) },
    inserir: async (t, l) => { await db.transaction(async tx => { for (const r of Array.isArray(l) ? l : [l]) { const k = Object.keys(r); await tx.query(`insert into ${id(t)}(${k.map(id)}) values(${k.map((_, i) => '$' + (i + 1))})`, k.map(x => r[x])) } }) },
    alterar: async (t, i, r) => { const k = Object.keys(r); await q(`update ${id(t)} set ${k.map((x, n) => `${id(x)}=$${n + 2}`)} where id=$1`, [i, ...k.map(x => r[x])]) },
    remover: async (t, f) => { const k = Object.keys(f); await q(`delete from ${id(t)} where ${k.map((x, i) => `${id(x)}=$${i + 1}`).join(' and ')}`, k.map(x => f[x])) },
    rpc: async (n, a) => { const k = Object.keys(a); return (await q(`select public.${id(n)}(${k.map((x, i) => `${id(x)}=>$${i + 1}`)}) r`, k.map(x => a[x])))[0].r } }
}
