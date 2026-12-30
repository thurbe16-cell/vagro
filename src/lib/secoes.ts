import type { Dados, Periodo } from './calculos'
import { no } from './calculos'
export type Secao = { id: string; r: string; g: string; n: (D: Dados, p: Periodo) => number; q?: string }
const t = (k: string, f?: (x: any) => boolean) => (D: Dados, p: Periodo) => D[k].filter(x => no(p)(x) && (!f || f(x))).length
export const SECOES: Secao[] = [
  { id: 'resultado', r: 'Resultado do período', g: 'Financeiro', n: t('lancamentos', x => x.afeta_resultado), q: 'lançamentos' },
  { id: 'custos', r: 'Pizza das despesas', g: 'Financeiro', n: t('lancamentos', x => x.afeta_resultado && x.tipo !== 'receita'), q: 'despesas' },
  { id: 'evolucao', r: 'Despesas e receita por mês', g: 'Financeiro', n: D => D.lancamentos.filter(x => x.afeta_resultado).length },
  { id: 'custoarea', r: 'Custo por talhão e piquete', g: 'Financeiro', n: D => D.areas.length, q: 'áreas' },
  { id: 'caixa', r: 'Caixa e contas em aberto', g: 'Financeiro', n: D => D.lancamentos.filter(x => x.afeta_caixa).length },
  { id: 'lancamentos', r: 'Lista de lançamentos', g: 'Financeiro', n: t('lancamentos'), q: 'lançamentos' },
  { id: 'leite', r: 'Gado de leite', g: 'Pecuária', n: (D, p) => t('producao_leite')(D, p) + t('leite_vendas')(D, p) + t('lancamentos', x => x.atividade === 'leite')(D, p), q: 'registros' },
  { id: 'corte', r: 'Gado de corte', g: 'Pecuária', n: D => D.lotes.filter(x => x.atividade !== 'leite').length, q: 'lotes' },
  { id: 'rebanho', r: 'Rebanho e lotação', g: 'Pecuária', n: D => D.lotes.length, q: 'lotes' },
  { id: 'manejos', r: 'Alimentação, sanidade e manejos', g: 'Pecuária', n: t('operacoes', x => x.modulo !== 'agricola'), q: 'manejos' },
  { id: 'cultivos', r: 'Cultivos e produtividade', g: 'Lavoura', n: D => D.cultivos.length, q: 'cultivos' },
  { id: 'aplicacoes', r: 'Aplicações e operações', g: 'Lavoura', n: t('operacoes', x => x.modulo === 'agricola'), q: 'operações' },
  { id: 'areas', r: 'Talhões e piquetes', g: 'Estrutura', n: D => D.areas.length, q: 'áreas' },
  { id: 'estoque', r: 'Estoque atual', g: 'Estrutura', n: D => D.estoque_itens.length, q: 'itens' },
  { id: 'maquinas', r: 'Máquinas e abastecimentos', g: 'Estrutura', n: D => D.maquinas.length, q: 'máquinas' },
  { id: 'tarefas', r: 'Tarefas pendentes', g: 'Acompanhamento', n: D => D.tarefas.filter(x => x.status !== 'concluida').length, q: 'tarefas' },
  { id: 'visitas', r: 'Visitas técnicas', g: 'Acompanhamento', n: t('visitas'), q: 'visitas' },
]
