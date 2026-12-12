import * as XLSX from 'xlsx'
import {
  BUDGET_HEADERS,
  MOVEMENT_HEADERS,
  budgetFromRow,
  classifyHeaders,
  excelText,
  movementFromRow,
  normalizeKey,
  parseCsv,
  roundMoney,
  type Budget,
  type FinanceData,
  type ParsedMovement,
} from './domain.ts'

export interface ParsedFile {
  movements: Array<ParsedMovement | null>
  budgets: Array<Budget | null> | null
}

function sheetKind(name: string): 'movements' | 'budgets' | 'unknown' {
  const folded = normalizeKey(name)
  if (['movimientos', 'movements', 'transacciones'].includes(folded)) return 'movements'
  if (['presupuesto', 'presupuestos', 'budget', 'budgets'].includes(folded)) return 'budgets'
  return 'unknown'
}

function isBlankRow(row: Record<string, unknown>): boolean {
  return Object.values(row).every((value) => {
    if (value == null) return true
    if (typeof value === 'number') return false
    if (value instanceof Date) return false
    return String(value).trim() === ''
  })
}

export function buildWorkbook(data: FinanceData): Uint8Array {
  const movements = data.movements
    .slice()
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id))
  const movementRows: (string | number)[][] = [
    [...MOVEMENT_HEADERS],
    ...movements.map((movement) => [
      movement.fecha,
      movement.tipo,
      excelText(movement.categoria),
      roundMoney(movement.monto),
      excelText(movement.nota),
    ]),
  ]
  const budgetRows: (string | number)[][] = [
    [...BUDGET_HEADERS],
    ...data.budgets.map((budget) => [excelText(budget.categoria), roundMoney(budget.limite)]),
  ]
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(movementRows), 'Movimientos')
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(budgetRows), 'Presupuesto')
  const out = XLSX.write(book, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer | Uint8Array | number[]
  if (out instanceof Uint8Array) return out
  return new Uint8Array(out)
}

export function readFinanceFile(data: ArrayBuffer | Uint8Array, filename: string): ParsedFile {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
  if (normalizeKey(filename).endsWith('.csv')) {
    const table = parseCsv(new TextDecoder('utf-8').decode(bytes))
    const kind = classifyHeaders(table.headers)
    if (kind === 'unknown') throw new Error('unrecognized')
    if (kind === 'budgets') return { movements: [], budgets: table.rows.map((row) => budgetFromRow(row)) }
    return { movements: table.rows.map((row) => movementFromRow(row)), budgets: null }
  }

  const book = XLSX.read(bytes, { type: 'array', cellDates: false })
  let movements: Array<ParsedMovement | null> = []
  let budgets: Array<Budget | null> | null = null
  let recognized = false

  for (const name of book.SheetNames) {
    const sheet = book.Sheets[name]
    if (!sheet) continue
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: '' })
    const headers = (Array.isArray(matrix[0]) ? matrix[0] : []).map((cell) => String(cell ?? ''))
    const byHeader = classifyHeaders(headers)
    const kind = byHeader !== 'unknown' ? byHeader : sheetKind(name)
    if (kind === 'unknown') continue
    recognized = true
    const records = XLSX.utils
      .sheet_to_json<Record<string, unknown>>(sheet, { defval: '', raw: true })
      .filter((row) => !isBlankRow(row))
    if (kind === 'budgets') budgets = [...(budgets ?? []), ...records.map((row) => budgetFromRow(row))]
    else movements = [...movements, ...records.map((row) => movementFromRow(row))]
  }

  if (!recognized) throw new Error('unrecognized')
  return { movements, budgets }
}
