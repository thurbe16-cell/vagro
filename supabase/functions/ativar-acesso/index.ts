// Primeiro acesso ou nova senha. Exige o código de ativação gerado para o e-mail autorizado.
const url = Deno.env.get('SUPABASE_URL')!
// chave nova (sb_secret_…) vai só em apikey; a antiga, em JWT, também em Authorization
const chave: string = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const responder = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const api = (caminho: string, metodo: string, corpo?: unknown) => fetch(url + caminho, { method: metodo, headers: { apikey: chave, ...(chave.startsWith('sb_') ? {} : { Authorization: `Bearer ${chave}` }), 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined })

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (req.method !== 'POST') return responder(405, { erro: 'Método não aceito.' })
  let d: Record<string, unknown>
  try { d = await req.json() } catch { return responder(400, { erro: 'Pedido inválido.' }) }
  const email = String(d.email ?? '').trim().toLowerCase(), codigo = String(d.codigo ?? ''), senha = String(d.senha ?? '')
  if (senha.length < 8 || senha.length > 72) return responder(400, { erro: 'A senha precisa ter de 8 a 72 caracteres.' })
  const v = await api('/rest/v1/rpc/consumir_codigo', 'POST', { p_email: email, p_codigo: codigo })
  if (!v.ok) return responder(500, { erro: 'Não foi possível verificar o código. Tente de novo.' })
  if ((await v.json()) !== true) return responder(403, { erro: 'E-mail ou código inválido, ou código vencido.' })
  const p = await api(`/rest/v1/perfis?select=id&email=eq.${encodeURIComponent(email)}`, 'GET')
  const [perfil] = p.ok ? await p.json() : []
  const r = perfil
    ? await api(`/auth/v1/admin/users/${perfil.id}`, 'PUT', { password: senha, email_confirm: true })
    : await api('/auth/v1/admin/users', 'POST', { email, password: senha, email_confirm: true, user_metadata: { nome: String(d.nome ?? '').slice(0, 120) } })
  if (!r.ok) { console.error('auth', r.status); return responder(400, { erro: 'A senha não foi aceita. Peça um novo código e use uma senha mais forte.' }) }
  return responder(200, { ok: true })
})
