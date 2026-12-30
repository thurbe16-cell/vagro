import { semAcento } from './formato'
/** Cada despesa tem a sua cor, sempre a mesma: no painel, nos módulos, nas listas e no PDF. */
const FIXAS: Record<string, string> = {
  'Mão de obra': '#3d6fd1', Alimentação: '#1e8a5a', 'Energia e combustível': '#f2a93b', Depreciação: '#6c5bc9', Sanidade: '#e5484d', 'Insumos de pastagem': '#8fbf3f',
  'Fertilizantes e corretivos': '#c8602c', 'Combustível e lubrificantes': '#17a2b8', Sementes: '#f0cc4a', Defensivos: '#a83e8c', 'Serviços e mão de obra': '#7fb2ec', 'Manutenção de máquinas': '#4a5a78',
  'Compra de animais': '#a9805b', Reprodução: '#ec7fa9', Arrendamento: '#0e7c86', 'Impostos e taxas': '#37408f', 'Assistência técnica': '#b7cf4b', 'Juros e tarifas': '#f07b3f', 'Peças e manutenção': '#7c8ca6', 'Outros insumos': '#bc9be0', 'Outros custos': '#a3ada8',
}
const POR = Object.fromEntries(Object.entries(FIXAS).map(([k, v]) => [semAcento(k), v])), LIVRES = ['#5a8f2b', '#b0407c', '#2b8fb0', '#c26a1c', '#7a62c9', '#7b5a36']
export const OUTROS = '#b4bbb6'
export const corDe = (c: string) => c === 'Outros' ? OUTROS : POR[semAcento(c)] ?? LIVRES[[...c].reduce((a, x) => (a * 31 + x.charCodeAt(0)) >>> 0, 7) % LIVRES.length]
export type Fatia = { nome: string; valor: number; cor: string; pct: number }
export function fatias(itens: { nome: string; valor: number }[], max = 9): Fatia[] {
  const l = itens.length > max ? [...itens.slice(0, max - 1), { nome: 'Outros', valor: itens.slice(max - 1).reduce((a, x) => a + x.valor, 0) }] : itens, t = l.reduce((a, x) => a + x.valor, 0) || 1
  return l.map(x => ({ ...x, cor: corDe(x.nome), pct: x.valor / t * 100 }))
}
/** texto escuro sobre as cores claras */
export const sobre = (h: string) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return r * .299 + g * .587 + b * .114 > 150 ? '#1c211e' : '#ffffff' }
