import * as XLSX from 'xlsx'
import {
  BUDGET_HEADERS,
  CARD_HEADERS,
  MONTH_BUDGET_HEADERS,
  MOVEMENT_HEADERS,
  PAYMENT_HEADERS,
  RECURRING_HEADERS,
  budgetFromRow,
  cardFromRow,
  cardName,
  classifyHeaders,
  excelText,
  metodoOf,
  monthBudgetFromRow,
  movementFromRow,
  normalizeKey,
  parseCsv,
  paymentFromRow,
  recurringFromRow,
  roundMoney,
  type Budget,
  type FinanceData,
  type ImportExtras,
  type ParsedMovement,
} from './domain.ts'

export interface ParsedFile {
  movements: Array<ParsedMovement | null>
  budgets: Array<Budget | null> | null
  extras: ImportExtras
}

type SheetKind = 'movements' | 'budgets' | 'monthBudgets' | 'cards' | 'payments' | 'recurrings' | 'unknown'

function sheetKind(name: string): SheetKind {
  const folded = normalizeKey(name)
  if (['movimientos', 'movements', 'transacciones'].includes(folded)) return 'movements'
  if (['presupuesto', 'presupuestos', 'budget', 'budgets'].includes(folded)) return 'budgets'
  if (['presupuesto por mes', 'presupuesto mensual', 'excepciones'].includes(folded)) return 'monthBudgets'
  if (['tarjetas', 'cards'].includes(folded)) return 'cards'
  if (['pagos tarjeta', 'pagos de tarjeta', 'pagos'].includes(folded)) return 'payments'
  if (['fijos', 'gastos fijos', 'recurrentes'].includes(folded)) return 'recurrings'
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
      metodoOf(movement),
      excelText(cardName(data.cards, movement.tarjetaId)),
    ]),
  ]
  const budgetRows: (string | number)[][] = [
    [...BUDGET_HEADERS],
    ...data.budgets.map((budget) => [excelText(budget.categoria), roundMoney(budget.limite)]),
  ]
  const monthBudgetRows: (string | number)[][] = [
    [...MONTH_BUDGET_HEADERS],
    ...data.monthBudgets
      .slice()
      .sort((a, b) => a.mes.localeCompare(b.mes) || a.categoria.localeCompare(b.categoria, 'es-MX'))
      .map((budget) => [budget.mes, excelText(budget.categoria), roundMoney(budget.limite)]),
  ]
  const recurringRows: (string | number)[][] = [
    [...RECURRING_HEADERS],
    ...data.recurrings.map((rule) => [
      excelText(rule.nombre),
      excelText(rule.categoria),
      roundMoney(rule.monto),
      rule.dia,
      rule.metodo,
      excelText(cardName(data.cards, rule.tarjetaId)),
      rule.activo ? 'si' : 'no',
      rule.ultimo,
    ]),
  ]
  const cardRows: (string | number)[][] = [
    [...CARD_HEADERS],
    ...data.cards.map((card) => [excelText(card.nombre), roundMoney(card.limite), card.corte, card.pago]),
  ]
  const paymentRows: (string | number)[][] = [
    [...PAYMENT_HEADERS],
    ...data.payments
      .slice()
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id))
      .map((payment) => [payment.fecha, excelText(cardName(data.cards, payment.tarjetaId)), roundMoney(payment.monto)]),
  ]

  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(movementRows), 'Movimientos')
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(budgetRows), 'Presupuesto')
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(monthBudgetRows), 'Presupuesto por mes')
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(recurringRows), 'Fijos')
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(cardRows), 'Tarjetas')
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(paymentRows), 'Pagos tarjeta')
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
    if (kind === 'budgets') {
      return { movements: [], budgets: table.rows.map((row) => budgetFromRow(row)), extras: {} }
    }
    return { movements: table.rows.map((row) => movementFromRow(row)), budgets: null, extras: {} }
  }

  const book = XLSX.read(bytes, { type: 'array', cellDates: false })
  let movements: Array<ParsedMovement | null> = []
  let budgets: Array<Budget | null> | null = null
  const extras: ImportExtras = {}
  let recognized = false

  for (const name of book.SheetNames) {
    const sheet = book.Sheets[name]
    if (!sheet) continue
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: '' })
    const headers = (Array.isArray(matrix[0]) ? matrix[0] : []).map((cell) => String(cell ?? ''))
    const byName = sheetKind(name)
    const byHeader = classifyHeaders(headers)
    const kind: SheetKind = byName !== 'unknown' ? byName : byHeader
    if (kind === 'unknown') continue
    recognized = true
    const records = XLSX.utils
      .sheet_to_json<Record<string, unknown>>(sheet, { defval: '', raw: true })
      .filter((row) => !isBlankRow(row))
    if (kind === 'budgets') budgets = [...(budgets ?? []), ...records.map((row) => budgetFromRow(row))]
    else if (kind === 'monthBudgets') {
      extras.monthBudgets = [...(extras.monthBudgets ?? []), ...records.map((row) => monthBudgetFromRow(row))]
    } else if (kind === 'cards') {
      extras.cards = [...(extras.cards ?? []), ...records.map((row) => cardFromRow(row))]
    } else if (kind === 'payments') {
      extras.payments = [...(extras.payments ?? []), ...records.map((row) => paymentFromRow(row))]
    } else if (kind === 'recurrings') {
      extras.recurrings = [...(extras.recurrings ?? []), ...records.map((row) => recurringFromRow(row))]
    } else movements = [...movements, ...records.map((row) => movementFromRow(row))]
  }

  if (!recognized) throw new Error('unrecognized')
  return { movements, budgets, extras }
}
