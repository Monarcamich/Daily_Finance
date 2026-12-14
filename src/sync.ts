import type { FinanceData } from './domain.ts'

// Piezas puras de la sincronización y de la copia de seguridad (sin Firebase ni navegador),
// para poder probarlas con node.

/** Texto JSON con las llaves ordenadas: sirve para saber si dos conjuntos de datos son iguales. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value))
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return Object.fromEntries(entries.map(([key, item]) => [key, sortKeys(item)]))
  }
  return value
}

export function isEmptyData(data: FinanceData): boolean {
  return (
    data.movements.length === 0 &&
    data.budgets.length === 0 &&
    data.monthBudgets.length === 0 &&
    data.recurrings.length === 0 &&
    data.cards.length === 0 &&
    data.payments.length === 0
  )
}

/** Firestore no acepta `undefined`; pasar por JSON deja solo valores válidos. */
export function toCloudPayload(data: FinanceData): Record<string, unknown> {
  return JSON.parse(JSON.stringify(data)) as Record<string, unknown>
}

const BACKUP_APP = 'mis-finanzas'

export function toBackupJson(data: FinanceData, now: Date = new Date()): string {
  return JSON.stringify({ app: BACKUP_APP, version: 2, guardado: now.toISOString(), data }, null, 2)
}

/** Saca los datos de una copia JSON (con o sin envoltorio). La validación fina la hace `parseData`. */
export function extractBackup(text: string): unknown {
  try {
    const parsed: unknown = JSON.parse(text)
    if (parsed && typeof parsed === 'object' && 'data' in parsed && (parsed as { app?: unknown }).app === BACKUP_APP) {
      return (parsed as { data: unknown }).data
    }
    return parsed
  } catch {
    return null
  }
}
