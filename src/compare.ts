import { movementsInMonth, roundMoney, shiftMonth, summarize, type FinanceData } from './domain.ts'

export interface MonthTotals {
  mes: string
  ingresos: number
  gastos: number
  saldo: number
}

export interface CategoryRow {
  categoria: string
  montos: number[]
}

export const MAX_COMPARE = 6

export function availableMonths(data: FinanceData, today: string): string[] {
  const keys = new Set<string>()
  const current = today.slice(0, 7)
  for (let back = 0; back < 6; back += 1) keys.add(shiftMonth(current, -back))
  for (const movement of data.movements) keys.add(movement.fecha.slice(0, 7))
  return [...keys].sort()
}

export function defaultCompare(month: string): string[] {
  return [shiftMonth(month, -2), shiftMonth(month, -1), month]
}

export function monthTotals(data: FinanceData, keys: string[], today: string): MonthTotals[] {
  return keys.map((mes) => {
    const summary = summarize(data, mes, today)
    return { mes, ingresos: summary.ingresos, gastos: summary.gastos, saldo: summary.saldo }
  })
}

export function compareCategories(data: FinanceData, keys: string[]): CategoryRow[] {
  const rows = new Map<string, number[]>()
  keys.forEach((key, index) => {
    for (const movement of movementsInMonth(data, key)) {
      if (movement.tipo !== 'gasto') continue
      const montos = rows.get(movement.categoria) ?? keys.map(() => 0)
      montos[index] = roundMoney(montos[index] + movement.monto)
      rows.set(movement.categoria, montos)
    }
  })
  return [...rows.entries()]
    .map(([categoria, montos]) => ({ categoria, montos }))
    .sort(
      (a, b) =>
        b.montos.reduce((sum, value) => sum + value, 0) - a.montos.reduce((sum, value) => sum + value, 0) ||
        a.categoria.localeCompare(b.categoria, 'es-MX'),
    )
}

// Cambio porcentual contra el mes anterior de la lista; null si no hay base.
export function percentChange(previous: number, current: number): number | null {
  if (previous <= 0) return null
  return Math.round(((current - previous) / previous) * 100)
}
