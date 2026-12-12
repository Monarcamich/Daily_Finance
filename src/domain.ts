export type MovementType = 'gasto' | 'ingreso'

export interface Movement {
  id: string
  fecha: string
  tipo: MovementType
  categoria: string
  monto: number
  nota: string
}

export interface Budget {
  categoria: string
  limite: number
}

export interface FinanceData {
  movements: Movement[]
  budgets: Budget[]
}

export interface ParsedMovement {
  fecha: string
  tipo: MovementType
  categoria: string
  monto: number
  nota: string
}

export interface ImportOutcome {
  data: FinanceData
  added: number
  duplicated: number
  skipped: number
  budgetsUpdated: boolean
}

export interface FilterOption {
  value: string
  label: string
}

export interface MonthSummary {
  ingresos: number
  gastos: number
  saldo: number
  hoy: number
  byCategory: { categoria: string; monto: number }[]
}

export const EXPENSE_CATEGORIES = [
  'Comida',
  'Transporte',
  'Casa',
  'Escuela',
  'Ocio',
  'Salud',
  'Otros',
] as const

export const INCOME_CATEGORIES = ['Mesada', 'Extra', 'Otros'] as const

export const MOVEMENT_HEADERS = ['fecha', 'tipo', 'categoria', 'monto', 'nota'] as const
export const BUDGET_HEADERS = ['categoria', 'limite'] as const

const EXPENSE_COLORS = ['#c45c26', '#2b6f8f', '#6d5a8f', '#1f6b4a', '#a15c7a', '#3e7d72', '#8a8175']
const INCOME_COLORS = ['#1f6b4a', '#2b6f8f', '#8a8175']

const MOVEMENT_HEADER_NAMES = ['fecha', 'date', 'dia', 'monto', 'importe', 'amount', 'cantidad']
const BUDGET_HEADER_NAMES = ['limite', 'limit', 'presupuesto']

export function normalizeKey(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase('es-MX')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
}

export function sameName(a: string, b: string): boolean {
  return normalizeKey(a) === normalizeKey(b)
}

export function roundMoney(value: number): number {
  const rounded = Math.round(value * 100) / 100
  return Object.is(rounded, -0) ? 0 : rounded
}

export function defaultData(): FinanceData {
  return {
    movements: [],
    budgets: EXPENSE_CATEGORIES.map((categoria) => ({ categoria, limite: 0 })),
  }
}

export function todayISO(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function monthKey(date = new Date()): string {
  return todayISO(date).slice(0, 7)
}

export function shiftMonth(key: string, delta: number): string {
  const [year, month] = key.split('-').map(Number)
  return monthKey(new Date(year, month - 1 + delta, 1))
}

export function shiftDay(fecha: string, delta: number): string {
  const [year, month, day] = fecha.split('-').map(Number)
  return todayISO(new Date(year, month - 1, day + delta))
}

export function monthLabel(key: string): string {
  const [year, month] = key.split('-').map(Number)
  const label = new Intl.DateTimeFormat('es-MX', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month - 1, 1))
  return label.charAt(0).toLocaleUpperCase('es-MX') + label.slice(1)
}

export function formatMoney(amount: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
  }).format(roundMoney(amount))
}

export function formatDay(fecha: string, today = todayISO()): string {
  if (fecha === today) return 'Hoy'
  if (fecha === shiftDay(today, -1)) return 'Ayer'
  const [year, month, day] = fecha.split('-').map(Number)
  if (!year || !month || !day) return fecha
  const sameYear = year === Number(today.slice(0, 4))
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'short',
    year: sameYear ? undefined : 'numeric',
  }).format(new Date(year, month - 1, day))
}

export function categoryColor(name: string, tipo: MovementType): string {
  const palette = tipo === 'gasto' ? EXPENSE_COLORS : INCOME_COLORS
  const list: readonly string[] = tipo === 'gasto' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES
  const index = list.findIndex((item) => sameName(item, name))
  if (index >= 0) return palette[index % palette.length]
  let hash = 0
  for (const char of normalizeKey(name)) hash = (hash * 33 + char.charCodeAt(0)) >>> 0
  return palette[hash % palette.length]
}

export function categoriesFor(tipo: MovementType, data: FinanceData): string[] {
  const base = tipo === 'gasto' ? [...EXPENSE_CATEGORIES] : [...INCOME_CATEGORIES]
  const extras: string[] = []
  const add = (name: string) => {
    const trimmed = name.trim()
    if (!trimmed) return
    if (base.some((item) => sameName(item, trimmed)) || extras.some((item) => sameName(item, trimmed))) return
    extras.push(trimmed)
  }
  for (const movement of data.movements) {
    if (movement.tipo === tipo) add(movement.categoria)
  }
  if (tipo === 'gasto') {
    for (const budget of data.budgets) add(budget.categoria)
  }
  return [...base, ...extras]
}

export function budgetCategories(data: FinanceData): string[] {
  return categoriesFor('gasto', data)
}

export function movementsInMonth(data: FinanceData, key: string): Movement[] {
  return data.movements
    .filter((movement) => movement.fecha.slice(0, 7) === key)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id))
}

export function summarize(data: FinanceData, key: string, today = todayISO()): MonthSummary {
  let ingresos = 0
  let gastos = 0
  const categories = new Map<string, number>()
  for (const movement of movementsInMonth(data, key)) {
    if (movement.tipo === 'ingreso') {
      ingresos += movement.monto
    } else {
      gastos += movement.monto
      categories.set(movement.categoria, (categories.get(movement.categoria) ?? 0) + movement.monto)
    }
  }
  const hoy = data.movements
    .filter((movement) => movement.tipo === 'gasto' && movement.fecha === today)
    .reduce((sum, movement) => sum + movement.monto, 0)
  const byCategory = [...categories.entries()]
    .map(([categoria, monto]) => ({ categoria, monto: roundMoney(monto) }))
    .sort((a, b) => b.monto - a.monto || a.categoria.localeCompare(b.categoria, 'es-MX'))
  return {
    ingresos: roundMoney(ingresos),
    gastos: roundMoney(gastos),
    saldo: roundMoney(ingresos - gastos),
    hoy: roundMoney(hoy),
    byCategory,
  }
}

export interface DaySpend {
  fecha: string
  dia: number
  monto: number
}

export function dailySpending(data: FinanceData, key: string): DaySpend[] {
  const [year, month] = key.split('-').map(Number)
  const days = new Date(year, month, 0).getDate()
  const totals = new Map<string, number>()
  for (const movement of movementsInMonth(data, key)) {
    if (movement.tipo !== 'gasto') continue
    totals.set(movement.fecha, (totals.get(movement.fecha) ?? 0) + movement.monto)
  }
  return Array.from({ length: days }, (_, index) => {
    const dia = index + 1
    const fecha = `${key}-${String(dia).padStart(2, '0')}`
    return { fecha, dia, monto: roundMoney(totals.get(fecha) ?? 0) }
  })
}

export interface HistogramBin {
  label: string
  count: number
}

const AMOUNT_BINS: { label: string; min: number; max: number }[] = [
  { label: 'Menos de $50', min: 0, max: 50 },
  { label: '$50 a $200', min: 50, max: 200 },
  { label: '$200 a $500', min: 200, max: 500 },
  { label: '$500 o más', min: 500, max: Number.POSITIVE_INFINITY },
]

export function expenseHistogram(movements: Movement[]): HistogramBin[] {
  const counts = AMOUNT_BINS.map(() => 0)
  for (const movement of movements) {
    if (movement.tipo !== 'gasto') continue
    const index = AMOUNT_BINS.findIndex((bin, binIndex) => {
      const openEnded = binIndex === AMOUNT_BINS.length - 1
      return movement.monto >= bin.min && (openEnded || movement.monto < bin.max)
    })
    if (index >= 0) counts[index] += 1
  }
  return AMOUNT_BINS.map((bin, index) => ({ label: bin.label, count: counts[index] }))
}

export function spentByCategory(data: FinanceData, key: string): Map<string, number> {
  const spent = new Map<string, number>()
  for (const movement of movementsInMonth(data, key)) {
    if (movement.tipo !== 'gasto') continue
    const current = budgetCategories(data).find((categoria) => sameName(categoria, movement.categoria)) ?? movement.categoria
    spent.set(current, roundMoney((spent.get(current) ?? 0) + movement.monto))
  }
  return spent
}

export function filterOptions(movements: Movement[], tipo: 'todos' | MovementType): FilterOption[] {
  const pool = tipo === 'todos' ? movements : movements.filter((movement) => movement.tipo === tipo)
  const entries: { tipo: MovementType; categoria: string }[] = []
  const seen = new Set<string>()
  const push = (entryTipo: MovementType, categoria: string) => {
    const value = `${entryTipo}:${categoria}`
    if (seen.has(value)) return
    if (!pool.some((movement) => movement.tipo === entryTipo && movement.categoria === categoria)) return
    seen.add(value)
    entries.push({ tipo: entryTipo, categoria })
  }
  for (const categoria of EXPENSE_CATEGORIES) push('gasto', categoria)
  for (const categoria of INCOME_CATEGORIES) push('ingreso', categoria)
  for (const movement of pool) push(movement.tipo, movement.categoria)
  const counts = new Map<string, number>()
  for (const entry of entries) counts.set(entry.categoria, (counts.get(entry.categoria) ?? 0) + 1)
  return entries.map((entry) => ({
    value: `${entry.tipo}:${entry.categoria}`,
    label: (counts.get(entry.categoria) ?? 0) > 1 ? `${entry.categoria} (${entry.tipo})` : entry.categoria,
  }))
}

export function movementKey(movement: {
  fecha: string
  tipo: string
  categoria: string
  monto: number
  nota: string
}): string {
  return [
    movement.fecha,
    movement.tipo,
    normalizeKey(movement.categoria),
    roundMoney(movement.monto).toFixed(2),
    movement.nota.trim().toLocaleLowerCase('es-MX'),
  ].join('|')
}

function canonical(name: string, options: string[]): string {
  return options.find((option) => sameName(option, name)) ?? name.trim()
}

export function applyImport(
  current: FinanceData,
  movements: Array<ParsedMovement | null>,
  budgets: Array<Budget | null> | null,
  createId: () => string = () => crypto.randomUUID(),
): ImportOutcome {
  const next = current.movements.slice()
  const seen = new Set(next.map(movementKey))
  let added = 0
  let duplicated = 0
  let skipped = 0

  for (const row of movements) {
    if (!row) {
      skipped += 1
      continue
    }
    const options = categoriesFor(row.tipo, { movements: next, budgets: current.budgets })
    const normalized: ParsedMovement = {
      fecha: row.fecha,
      tipo: row.tipo,
      categoria: canonical(row.categoria, options),
      monto: roundMoney(row.monto),
      nota: row.nota.trim(),
    }
    const key = movementKey(normalized)
    if (seen.has(key)) {
      duplicated += 1
      continue
    }
    seen.add(key)
    next.push({ ...normalized, id: createId() })
    added += 1
  }

  let nextBudgets = current.budgets.map((budget) => ({ ...budget }))
  let budgetsUpdated = false
  if (budgets) {
    for (const row of budgets) {
      if (!row) {
        skipped += 1
        continue
      }
      const options = categoriesFor('gasto', { movements: next, budgets: nextBudgets })
      const categoria = canonical(row.categoria, options)
      const limite = roundMoney(row.limite)
      const index = nextBudgets.findIndex((budget) => sameName(budget.categoria, categoria))
      if (index >= 0) {
        if (nextBudgets[index].limite !== limite) {
          nextBudgets[index] = { categoria: nextBudgets[index].categoria, limite }
          budgetsUpdated = true
        }
      } else {
        nextBudgets.push({ categoria, limite })
        budgetsUpdated = true
      }
    }
  }

  return {
    data: { movements: next, budgets: nextBudgets },
    added,
    duplicated,
    skipped,
    budgetsUpdated,
  }
}

export function importMessage(result: Pick<ImportOutcome, 'added' | 'duplicated' | 'skipped' | 'budgetsUpdated'>): string {
  if (result.added === 0 && result.duplicated === 0 && result.skipped === 0) {
    return result.budgetsUpdated ? 'Presupuesto actualizado.' : 'El archivo no traía movimientos nuevos.'
  }
  const parts: string[] = []
  if (result.added === 1) parts.push('1 movimiento nuevo')
  else if (result.added > 1) parts.push(`${result.added} movimientos nuevos`)
  else parts.push('Sin movimientos nuevos')
  if (result.duplicated === 1) parts.push('1 ya estaba')
  else if (result.duplicated > 1) parts.push(`${result.duplicated} ya estaban`)
  if (result.skipped === 1) parts.push('1 fila no se pudo leer')
  else if (result.skipped > 1) parts.push(`${result.skipped} filas no se pudieron leer`)
  if (result.budgetsUpdated) parts.push('presupuesto actualizado')
  return parts.map((part) => part.charAt(0).toLocaleUpperCase('es-MX') + part.slice(1)).join('. ') + '.'
}

export function excelText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
}

function readText(value: string): string {
  const trimmed = value.trim()
  if (trimmed.startsWith("'") && /^[=+\-@]/.test(trimmed.slice(1))) return trimmed.slice(1)
  return trimmed
}

export function parseMonto(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.abs(value) : null
  if (value == null) return null
  let text = String(value).trim()
  if (!text) return null
  text = text.replace(/mxn/gi, '').replace(/\$/g, '').replace(/\s/g, '')
  if (!text || text === '-' || text === '+') return null
  const negative = text.startsWith('-') || text.startsWith('(')
  text = text.replace(/[()]/g, '').replace(/^\+/, '').replace(/^-/, '')
  const hasComma = text.includes(',')
  const hasDot = text.includes('.')
  if (hasComma && hasDot) {
    if (text.lastIndexOf(',') > text.lastIndexOf('.')) text = text.replace(/\./g, '').replace(',', '.')
    else text = text.replace(/,/g, '')
  } else if (hasComma) {
    const parts = text.split(',')
    if (parts.length === 2 && parts[1].length > 0 && parts[1].length <= 2) text = `${parts[0].replace(/\./g, '')}.${parts[1]}`
    else text = text.replace(/,/g, '')
  }
  const amount = Number(text)
  if (!Number.isFinite(amount)) return null
  return Math.abs(negative ? -amount : amount)
}

export function parseFecha(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const year = value.getUTCFullYear()
    const month = String(value.getUTCMonth() + 1).padStart(2, '0')
    const day = String(value.getUTCDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const whole = Math.floor(value)
    if (whole < 1 || whole > 80000) return null
    const utc = new Date(Date.UTC(1970, 0, 1) + (whole - 25569) * 86400000)
    if (Number.isNaN(utc.getTime())) return null
    const year = utc.getUTCFullYear()
    const month = String(utc.getUTCMonth() + 1).padStart(2, '0')
    const day = String(utc.getUTCDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }
  if (typeof value !== 'string') return null
  const text = value.trim()
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return validDate(Number(iso[1]), Number(iso[2]), Number(iso[3]))
  const local = text.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/)
  if (!local) return null
  let day = Number(local[1])
  let month = Number(local[2])
  let year = Number(local[3])
  if (year < 100) year += 2000
  if (month > 12 && day <= 12) {
    const swap = day
    day = month
    month = swap
  }
  return validDate(year, month, day)
}

function validDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function parseTipo(value: unknown): MovementType | null {
  if (value == null) return null
  const text = normalizeKey(String(value))
  if (['gasto', 'gastos', 'egreso', 'egresos', 'expense'].includes(text)) return 'gasto'
  if (['ingreso', 'ingresos', 'income'].includes(text)) return 'ingreso'
  return null
}

function pick(row: Record<string, unknown>, keys: string[]): unknown {
  const lowered = new Map<string, unknown>()
  for (const [key, value] of Object.entries(row)) lowered.set(normalizeKey(key), value)
  for (const key of keys) {
    const value = lowered.get(normalizeKey(key))
    if (value == null) continue
    if (typeof value === 'string' && value.trim() === '') continue
    return value
  }
  return undefined
}

export function movementFromRow(row: Record<string, unknown>): ParsedMovement | null {
  const fecha = parseFecha(pick(row, ['fecha', 'date', 'dia']))
  const tipo = parseTipo(pick(row, ['tipo', 'type']))
  const categoria = readText(pick(row, ['categoria', 'category']) == null ? '' : String(pick(row, ['categoria', 'category'])))
  const monto = parseMonto(pick(row, ['monto', 'importe', 'amount', 'cantidad']))
  const nota = readText(pick(row, ['nota', 'notas', 'note', 'descripcion']) == null ? '' : String(pick(row, ['nota', 'notas', 'note', 'descripcion'])))
  if (!fecha || !tipo || !categoria || monto == null || monto <= 0) return null
  return { fecha, tipo, categoria, monto: roundMoney(monto), nota }
}

export function budgetFromRow(row: Record<string, unknown>): Budget | null {
  const categoria = readText(pick(row, ['categoria', 'category']) == null ? '' : String(pick(row, ['categoria', 'category'])))
  const limite = parseMonto(pick(row, ['limite', 'limit', 'presupuesto']))
  if (!categoria || limite == null || limite < 0) return null
  return { categoria, limite: roundMoney(limite) }
}

export function classifyHeaders(headers: string[]): 'movements' | 'budgets' | 'unknown' {
  const normalized = headers.map((header) => normalizeKey(header))
  if (normalized.some((header) => MOVEMENT_HEADER_NAMES.includes(header))) return 'movements'
  if (normalized.some((header) => BUDGET_HEADER_NAMES.includes(header))) return 'budgets'
  return 'unknown'
}

function detectDelimiter(text: string): ',' | ';' {
  const first = text.split(/\r?\n/, 1)[0] ?? ''
  let commas = 0
  let semis = 0
  let inQuotes = false
  for (let index = 0; index < first.length; index += 1) {
    const char = first[index]
    if (char === '"') {
      if (inQuotes && first[index + 1] === '"') {
        index += 1
        continue
      }
      inQuotes = !inQuotes
      continue
    }
    if (inQuotes) continue
    if (char === ',') commas += 1
    if (char === ';') semis += 1
  }
  return semis > commas ? ';' : ','
}

function parseCsvTable(text: string, delimiter: ',' | ';'): string[][] {
  const source = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]
    if (inQuotes) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"'
          index += 1
        } else {
          inQuotes = false
        }
      } else {
        cell += char
      }
      continue
    }
    if (char === '"') {
      inQuotes = true
      continue
    }
    if (char === delimiter) {
      row.push(cell)
      cell = ''
      continue
    }
    if (char === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
      continue
    }
    cell += char
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

export function parseCsv(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const source = text.replace(/^\uFEFF/, '')
  const table = parseCsvTable(source, detectDelimiter(source))
  if (table.length === 0) return { headers: [], rows: [] }
  const headers = table[0].map((header) => header.trim().toLowerCase())
  const rows: Record<string, string>[] = []
  for (const cells of table.slice(1)) {
    if (cells.every((cell) => cell.trim() === '')) continue
    const record: Record<string, string> = {}
    headers.forEach((header, index) => {
      if (!header) return
      record[header] = (cells[index] ?? '').trim()
    })
    rows.push(record)
  }
  return { headers, rows }
}

function csvCell(value: string): string {
  const safe = excelText(value)
  if (/[",\n\r]/.test(safe)) return `"${safe.replaceAll('"', '""')}"`
  return safe
}

export function toCsv(movements: Movement[]): string {
  const lines = [MOVEMENT_HEADERS.join(',')]
  const sorted = movements.slice().sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id))
  for (const movement of sorted) {
    lines.push(
      [
        movement.fecha,
        movement.tipo,
        csvCell(movement.categoria),
        roundMoney(movement.monto).toFixed(2),
        csvCell(movement.nota),
      ].join(','),
    )
  }
  return `\uFEFF${lines.join('\n')}\n`
}

export function budgetStatus(spent: number, limite: number): string {
  if (limite <= 0) return 'Sin límite'
  const left = roundMoney(limite - spent)
  if (left < 0) return `Te pasaste ${formatMoney(Math.abs(left))}`
  if (left === 0) return 'Límite alcanzado'
  return `Te quedan ${formatMoney(left)}`
}
