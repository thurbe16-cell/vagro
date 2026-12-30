import { createClient, type SupabaseClient } from '@supabase/supabase-js'
export type Linha = Record<string, any>
export interface Banco {
  previa: boolean
  sessao(): Promise<{ id: string; email: string } | null>
  aoSair(f: () => void): void
  entrar(email: string, senha: string): Promise<void>
  ativar(d: { nome: string; email: string; codigo: string; senha: string }): Promise<void>
  sair(): Promise<void>
  trocarSenha(senha: string): Promise<void>
  listar(tabela: string, filtro?: Linha, ordem?: string, limite?: number): Promise<Linha[]>
  inserir(tabela: string, linhas: Linha | Linha[]): Promise<void>
  alterar(tabela: string, id: string, d: Linha): Promise<void>
  remover(tabela: string, filtro: Linha): Promise<void>
  rpc(nome: string, args: Linha): Promise<any>
}
const UNICOS: Record<string, string> = {
  produtor_documento_unico: 'Já existe um produtor com este CPF ou CNPJ.', propriedade_nome_unico: 'Este produtor já tem uma fazenda com este nome.',
  area_nome_unico: 'Já existe uma área com este nome nesta fazenda.', item_nome_unico: 'Já existe um item de estoque com este nome.',
  lote_nome_unico: 'Já existe um lote com este nome.', maquina_nome_unico: 'Já existe uma máquina com este nome.',
  leite_dia_unico: 'Já há produção registrada neste dia para este lote. Edite o registro existente.',
  leite_venda_unica: 'Já existe um fechamento para este comprador nesta data.', insumo_unico: 'O mesmo insumo aparece mais de uma vez.', _pkey: 'Este registro já foi salvo.',
}
export function mensagem(e: any): string {
  const m = String(e?.message ?? e)
  for (const k in UNICOS) if (m.includes(k)) return UNICOS[k]
  if (e?.code === 'P0001') return m
  if (/row-level|permission denied/.test(m) || e?.code === '42501') return 'Você não tem permissão para fazer isto.'
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Sem conexão. Nada foi salvo; confira a internet e tente de novo.'
  if (/Invalid login/i.test(m)) return 'E-mail ou senha incorretos.'
  if (/check constraint|violates|out of range|invalid input/.test(m)) return 'Algum valor não é aceito. Revise os campos e tente de novo.'
  return m
}
const conf = (globalThis as any).VAGRO_CONFIG ?? {}
export const configurado = Boolean(conf.url && conf.chave)
class NoSupabase implements Banco {
  previa = false; c: SupabaseClient
  constructor() { this.c = createClient(conf.url, conf.chave) }
  private ok<T>(r: { data: T; error: any }): T { if (r.error) throw r.error; return r.data }
  async sessao() { const u = (await this.c.auth.getSession()).data.session?.user; return u ? { id: u.id, email: u.email! } : null }
  aoSair(f: () => void) { this.c.auth.onAuthStateChange(e => { if (e === 'SIGNED_OUT') f() }) }
  async entrar(email: string, password: string) { this.ok(await this.c.auth.signInWithPassword({ email, password }) as any) }
  async ativar(d: any) {
    const r = await fetch(conf.url + '/functions/v1/ativar-acesso', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: conf.chave }, body: JSON.stringify(d) })
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erro ?? 'Não foi possível ativar o acesso.')
    await this.entrar(d.email, d.senha)
  }
  async sair() { await this.c.auth.signOut() }
  async trocarSenha(password: string) { this.ok(await this.c.auth.updateUser({ password }) as any) }
  async listar(t: string, filtro: Linha = {}, ordem = 'criado_em', limite = Infinity) {
    const tudo: Linha[] = []
    for (let i = 0; tudo.length < limite; i += 1000) {
      let q = this.c.from(t).select('*').order(ordem, { ascending: false })
      if (t !== 'permissoes') q = q.order('id')
      for (const k in filtro) q = filtro[k] === null ? q.is(k, null) : q.eq(k, filtro[k])
      const p = this.ok(await q.range(i, Math.min(i + 1000, limite) - 1)) as Linha[]
      tudo.push(...p); if (p.length < 1000) break
    }
    return tudo
  }
  async inserir(t: string, l: Linha | Linha[]) { this.ok(await this.c.from(t).insert(l) as any) }
  async alterar(t: string, id: string, d: Linha) { if (!(this.ok(await this.c.from(t).update(d).eq('id', id).select('id')) as any[]).length) throw Object.assign(new Error('permission denied'), { code: '42501' }) }
  async remover(t: string, f: Linha) { this.ok(await this.c.from(t).delete().match(f) as any) }
  async rpc(n: string, a: Linha) { return this.ok(await this.c.rpc(n, a) as any) }
}
export async function abrirBanco(): Promise<Banco> {
  if (import.meta.env.VITE_PREVIA) return (await import('../previa/banco-local')).abrir()
  return new NoSupabase()
}
