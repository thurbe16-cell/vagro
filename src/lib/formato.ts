const nf = (min: number, max = min) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max })
export const VAZIO = '—'
const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
export const num = (n: unknown, d = 0, max = d) => { const x = n == null || n === '' ? NaN : Number(n); return ok(x) ? nf(d, max).format(x) : VAZIO }
export const moeda = (n: unknown, d = 0) => { const x = n == null || n === '' ? NaN : Number(n); return ok(x) ? (x < 0 ? '−' : '') + 'R$ ' + nf(d).format(Math.abs(x)) : VAZIO }
export const pct = (n: unknown, d = 1) => ok(n) ? nf(d).format(n) + '%' : VAZIO
export const comUn = (n: unknown, un: string, d = 0, max = d) => { const t = num(n, d, max); return t === VAZIO ? t : `${t} ${un}` }
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const hoje = () => iso(new Date())
export const dia = (s: string) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))
export const data = (s?: string | null) => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : VAZIO
export const somarDias = (s: string, n: number) => { const d = dia(s); d.setDate(d.getDate() + n); return iso(d) }
export const diasEntre = (a: string, b: string) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 864e5)
export const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
export const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const mesCurto = (ym: string) => `${MESES[+ym.slice(5, 7) - 1]}/${ym.slice(2, 4)}`
export const fimDoMes = (ym: string) => iso(new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0))
/** aceita "1.234,56", "1234,56" e "1234.56" */
export function lerNumero(t: string): number | null {
  let s = t.replace(/[R$\s]/g, ''); if (!s) return null
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
  return /^-?\d*\.?\d+$/.test(s) ? Number(s) : NaN
}
export const escreverNumero = (n: unknown) => n == null || n === '' ? '' : nf(0, 4).format(Number(n))
export const documento = (d?: string | null) => !d ? VAZIO : d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
export function documentoValido(d: string) {
  const dv = (s: string, pesos: number[]) => { const r = pesos.reduce((a, p, i) => a + p * +s[i], 0) % 11; return r < 2 ? 0 : 11 - r }
  if (/^(\d)\1+$/.test(d)) return false
  if (d.length === 11) { const p = [10, 9, 8, 7, 6, 5, 4, 3, 2]; return dv(d, p) === +d[9] && dv(d, [11, ...p]) === +d[10] }
  if (d.length === 14) { const p = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; return dv(d, p) === +d[12] && dv(d, [6, ...p]) === +d[13] }
  return false
}
export const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
