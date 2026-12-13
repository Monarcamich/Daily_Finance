export type MovementType = 'gasto' | 'ingreso'
export type Metodo = 'efectivo' | 'debito' | 'transferencia' | 'tarjeta'

export interface Movement {
  id: string
  fecha: string
  tipo: MovementType
  categoria: string
  monto: number
  nota: string
  metodo?: Metodo
  tarjetaId?: string
  reglaId?: string
}

export interface Budget {
  categoria: string
  limite: number
}

export interface MonthBudget {
  mes: string
  categoria: string
  limite: number
}

export interface Card {
  id: string
  nombre: string
  limite: number
  corte: number
  pago: number
}

export interface CardPayment {
  id: string
  tarjetaId: string
  fecha: string
  monto: number
}

export interface Recurring {
  id: string
  nombre: string
  categoria: string
  monto: number
  dia: number
  metodo: Metodo
  tarjetaId?: string
  activo: boolean
  ultimo: string
}

export interface FinanceData {
  movements: Movement[]
  budgets: Budget[]
  monthBudgets: MonthBudget[]
  recurrings: Recurring[]
  cards: Card[]
  payments: CardPayment[]
}

export interface ParsedMovement {
  fecha: string
  tipo: MovementType
  categoria: string
  monto: number
  nota: string
  metodo: Metodo
  tarjeta: string
}

export interface ParsedCard {
  nombre: string
  limite: number
  corte: number
  pago: number
}

export interface ParsedPayment {
  fecha: string
  tarjeta: string
  monto: number
}

export interface ParsedRecurring {
  nombre: string
  categoria: string
  monto: number
  dia: number
  metodo: Metodo
  tarjeta: string
  activo: boolean
  ultimo: string | null
}

export interface ImportExtras {
  monthBudgets?: Array<MonthBudget | null> | null
  cards?: Array<ParsedCard | null> | null
  payments?: Array<ParsedPayment | null> | null
  recurrings?: Array<ParsedRecurring | null> | null
}

export interface ImportOutcome {
  data: FinanceData
  added: number
  duplicated: number
  skipped: number
  budgetsUpdated: boolean
  cardsAdded: number
  cardsInferred: number
  paymentsAdded: number
  recurringsAdded: number
}

export const METODOS: { id: Metodo; label: string }[] = [
  { id: 'efectivo', label: 'Efectivo' },
  { id: 'debito', label: 'Débito' },
  { id: 'transferencia', label: 'Transferencia' },
  { id: 'tarjeta', label: 'Tarjeta de crédito' },
]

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

export const MOVEMENT_HEADERS = ['fecha', 'tipo', 'categoria', 'monto', 'nota', 'metodo', 'tarjeta'] as const
export const BUDGET_HEADERS = ['categoria', 'limite'] as const
export const MONTH_BUDGET_HEADERS = ['mes', 'categoria', 'limite'] as const
export const CARD_HEADERS = ['nombre', 'limite', 'corte', 'pago'] as const
export const PAYMENT_HEADERS = ['fecha', 'tarjeta', 'monto'] as const
export const RECURRING_HEADERS = ['nombre', 'categoria', 'monto', 'dia', 'metodo', 'tarjeta', 'activo', 'ultimo'] as const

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
    budgets: [],
    monthBudgets: [],
    recurrings: [],
    cards: [],
    payments: [],
  }
}

export function metodoOf(movement: { metodo?: Metodo }): Metodo {
  return movement.metodo ?? 'efectivo'
}

export function metodoLabel(metodo: Metodo): string {
  return METODOS.find((item) => item.id === metodo)?.label ?? 'Efectivo'
}

export function parseMetodo(value: unknown): Metodo | null {
  if (value == null) return null
  const text = normalizeKey(String(value))
  if (['efectivo', 'cash'].includes(text)) return 'efectivo'
  if (['debito', 'debit', 'tarjeta de debito'].includes(text)) return 'debito'
  if (['transferencia', 'transfer', 'spei', 'deposito'].includes(text)) return 'transferencia'
  if (['tarjeta', 'credito', 'credit', 'tarjeta de credito', 'tarjeta de crédito'].includes(text)) return 'tarjeta'
  return null
}

export function daysInMonth(key: string): number {
  const [year, month] = key.split('-').map(Number)
  return new Date(year, month, 0).getDate()
}

export function dayInMonth(key: string, dia: number): string {
  const day = Math.min(Math.max(1, Math.trunc(dia)), daysInMonth(key))
  return `${key}-${String(day).padStart(2, '0')}`
}

export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number)
  const [ty, tm, td] = to.split('-').map(Number)
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000)
}

export function monthShortLabel(key: string): string {
  const [year, month] = key.split('-').map(Number)
  const short = new Intl.DateTimeFormat('es-MX', { month: 'short' })
    .format(new Date(year, month - 1, 1))
    .replace('.', '')
  return `${short.charAt(0).toLocaleUpperCase('es-MX')}${short.slice(1)} ${year}`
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
    for (const budget of data.monthBudgets) add(budget.categoria)
    for (const rule of data.recurrings) add(rule.categoria)
  }
  return [...base, ...extras]
}

export function budgetCategories(data: FinanceData): string[] {
  return categoriesFor('gasto', data)
}

export function budgetedCategories(data: FinanceData, key: string): string[] {
  return budgetCategories(data).filter(
    (categoria) =>
      data.budgets.some((budget) => sameName(budget.categoria, categoria)) ||
      data.monthBudgets.some((budget) => budget.mes === key && sameName(budget.categoria, categoria)),
  )
}

export function effectiveLimit(data: FinanceData, key: string, categoria: string): { limite: number; propio: boolean } {
  const own = data.monthBudgets.find((budget) => budget.mes === key && sameName(budget.categoria, categoria))
  if (own) return { limite: own.limite, propio: true }
  const fixed = data.budgets.find((budget) => sameName(budget.categoria, categoria))
  return { limite: fixed?.limite ?? 0, propio: false }
}

export function setFixedLimit(data: FinanceData, categoria: string, limite: number): FinanceData {
  const value = roundMoney(Math.max(0, limite))
  const exists = data.budgets.some((budget) => sameName(budget.categoria, categoria))
  return {
    ...data,
    budgets: exists
      ? data.budgets.map((budget) => (sameName(budget.categoria, categoria) ? { ...budget, limite: value } : budget))
      : [...data.budgets, { categoria: categoria.trim(), limite: value }],
  }
}

export function setMonthLimit(data: FinanceData, key: string, categoria: string, limite: number | null): FinanceData {
  const rest = data.monthBudgets.filter((budget) => !(budget.mes === key && sameName(budget.categoria, categoria)))
  if (limite == null) return { ...data, monthBudgets: rest }
  return {
    ...data,
    monthBudgets: [...rest, { mes: key, categoria: categoria.trim(), limite: roundMoney(Math.max(0, limite)) }],
  }
}

/**
 * Crea un presupuesto para `mes`. Con alcance "fijo" se repite cada mes; con "mes" solo vale en ese mes.
 * La categoría puede ser una existente o una nueva escrita por la persona.
 */
export function addBudget(
  data: FinanceData,
  nombre: string,
  limite: number | null,
  alcance: 'fijo' | 'mes',
  mes: string,
): { data: FinanceData; error: string | null } {
  const name = nombre.trim().replace(/\s+/g, ' ')
  if (!name) return { data, error: 'Elige o escribe una categoría.' }
  if (name.length > 28) return { data, error: 'Usa un nombre más corto (28 letras o menos).' }
  if (limite == null || limite <= 0) return { data, error: 'Escribe un límite mayor que cero.' }
  const categoria = budgetCategories(data).find((item) => sameName(item, name)) ?? name
  if (budgetedCategories(data, mes).some((item) => sameName(item, categoria))) {
    return { data, error: 'Esa categoría ya tiene presupuesto. Cámbialo en la lista.' }
  }
  return {
    data: alcance === 'fijo' ? setFixedLimit(data, categoria, limite) : setMonthLimit(data, mes, categoria, limite),
    error: null,
  }
}

/** Quita el presupuesto fijo y los de cada mes de una categoría. Los movimientos no se tocan. */
export function removeBudget(data: FinanceData, categoria: string): FinanceData {
  return {
    ...data,
    budgets: data.budgets.filter((budget) => !sameName(budget.categoria, categoria)),
    monthBudgets: data.monthBudgets.filter((budget) => !sameName(budget.categoria, categoria)),
  }
}

export function spentByMetodo(data: FinanceData, key: string): { metodo: Metodo; monto: number }[] {
  const totals = new Map<Metodo, number>()
  for (const movement of movementsInMonth(data, key)) {
    if (movement.tipo !== 'gasto') continue
    const metodo = metodoOf(movement)
    totals.set(metodo, (totals.get(metodo) ?? 0) + movement.monto)
  }
  return [...totals.entries()]
    .map(([metodo, monto]) => ({ metodo, monto: roundMoney(monto) }))
    .sort((a, b) => b.monto - a.monto)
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

export function recurringKey(rule: { nombre: string; categoria: string; monto: number; dia: number }): string {
  return [
    normalizeKey(rule.nombre),
    normalizeKey(rule.categoria),
    roundMoney(rule.monto).toFixed(2),
    rule.dia,
  ].join('|')
}

function paymentKey(tarjetaId: string, fecha: string, monto: number): string {
  return `${tarjetaId}|${fecha}|${roundMoney(monto).toFixed(2)}`
}

export function applyImport(
  current: FinanceData,
  movements: Array<ParsedMovement | null>,
  budgets: Array<Budget | null> | null,
  createId: () => string = () => crypto.randomUUID(),
  extras: ImportExtras = {},
  today: string = todayISO(),
): ImportOutcome {
  const next = current.movements.slice()
  const seen = new Set(next.map(movementKey))
  const cards = current.cards.map((card) => ({ ...card }))
  let added = 0
  let duplicated = 0
  let skipped = 0
  let cardsAdded = 0
  let cardsInferred = 0
  let paymentsAdded = 0
  let recurringsAdded = 0
  let budgetsUpdated = false

  for (const row of extras.cards ?? []) {
    if (!row) {
      skipped += 1
      continue
    }
    if (cards.some((card) => sameName(card.nombre, row.nombre))) continue
    cards.push({
      id: createId(),
      nombre: row.nombre.trim(),
      limite: roundMoney(row.limite),
      corte: row.corte,
      pago: row.pago,
    })
    cardsAdded += 1
  }

  const cardFor = (name: string) => {
    const trimmed = name.trim()
    if (!trimmed) return undefined
    const found = cards.find((card) => sameName(card.nombre, trimmed))
    if (found) return found
    const card: Card = { id: createId(), nombre: trimmed, limite: 0, corte: 1, pago: 20 }
    cards.push(card)
    cardsAdded += 1
    cardsInferred += 1
    return card
  }

  for (const row of movements) {
    if (!row) {
      skipped += 1
      continue
    }
    const options = categoriesFor(row.tipo, { ...current, movements: next })
    const normalized: ParsedMovement = {
      fecha: row.fecha,
      tipo: row.tipo,
      categoria: canonical(row.categoria, options),
      monto: roundMoney(row.monto),
      nota: row.nota.trim(),
      metodo: row.metodo,
      tarjeta: row.tarjeta,
    }
    const key = movementKey(normalized)
    if (seen.has(key)) {
      duplicated += 1
      continue
    }
    seen.add(key)
    const card = row.tipo === 'gasto' && row.metodo === 'tarjeta' ? cardFor(row.tarjeta) : undefined
    next.push({
      id: createId(),
      fecha: normalized.fecha,
      tipo: normalized.tipo,
      categoria: normalized.categoria,
      monto: normalized.monto,
      nota: normalized.nota,
      metodo: row.metodo,
      ...(card ? { tarjetaId: card.id } : {}),
    })
    added += 1
  }

  const nextBudgets = current.budgets.map((budget) => ({ ...budget }))
  if (budgets) {
    for (const row of budgets) {
      if (!row) {
        skipped += 1
        continue
      }
      const options = categoriesFor('gasto', { ...current, movements: next, budgets: nextBudgets })
      const categoria = canonical(row.categoria, options)
      const limite = roundMoney(row.limite)
      const index = nextBudgets.findIndex((budget) => sameName(budget.categoria, categoria))
      if (limite <= 0) {
        // Un límite en cero es "sin presupuesto": no se crea uno nuevo y el que había se quita.
        if (index >= 0) {
          nextBudgets.splice(index, 1)
          budgetsUpdated = true
        }
      } else if (index >= 0) {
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

  const nextMonthBudgets = current.monthBudgets.map((budget) => ({ ...budget }))
  for (const row of extras.monthBudgets ?? []) {
    if (!row) {
      skipped += 1
      continue
    }
    const options = categoriesFor('gasto', {
      ...current,
      movements: next,
      budgets: nextBudgets,
      monthBudgets: nextMonthBudgets,
    })
    const categoria = canonical(row.categoria, options)
    const limite = roundMoney(row.limite)
    const index = nextMonthBudgets.findIndex((budget) => budget.mes === row.mes && sameName(budget.categoria, categoria))
    if (index >= 0) {
      if (nextMonthBudgets[index].limite !== limite) {
        nextMonthBudgets[index] = { ...nextMonthBudgets[index], limite }
        budgetsUpdated = true
      }
    } else {
      nextMonthBudgets.push({ mes: row.mes, categoria, limite })
      budgetsUpdated = true
    }
  }

  const rules = current.recurrings.map((rule) => ({ ...rule }))
  for (const row of extras.recurrings ?? []) {
    if (!row) {
      skipped += 1
      continue
    }
    const options = categoriesFor('gasto', {
      ...current,
      movements: next,
      budgets: nextBudgets,
      monthBudgets: nextMonthBudgets,
      recurrings: rules,
    })
    const categoria = canonical(row.categoria, options)
    const key = recurringKey({ nombre: row.nombre, categoria, monto: row.monto, dia: row.dia })
    if (rules.some((rule) => recurringKey(rule) === key)) continue
    const card = row.metodo === 'tarjeta' ? cardFor(row.tarjeta) : undefined
    rules.push({
      id: createId(),
      nombre: row.nombre.trim(),
      categoria,
      monto: roundMoney(row.monto),
      dia: row.dia,
      metodo: row.metodo,
      ...(card ? { tarjetaId: card.id } : {}),
      activo: row.activo,
      ultimo: row.ultimo ?? shiftMonth(today.slice(0, 7), -1),
    })
    recurringsAdded += 1
  }

  const payments = current.payments.map((payment) => ({ ...payment }))
  const seenPayments = new Set(payments.map((payment) => paymentKey(payment.tarjetaId, payment.fecha, payment.monto)))
  for (const row of extras.payments ?? []) {
    if (!row) {
      skipped += 1
      continue
    }
    const card = cardFor(row.tarjeta)
    if (!card) {
      skipped += 1
      continue
    }
    const key = paymentKey(card.id, row.fecha, row.monto)
    if (seenPayments.has(key)) continue
    seenPayments.add(key)
    payments.push({ id: createId(), tarjetaId: card.id, fecha: row.fecha, monto: roundMoney(row.monto) })
    paymentsAdded += 1
  }

  return {
    data: {
      movements: next,
      budgets: nextBudgets,
      monthBudgets: nextMonthBudgets,
      recurrings: rules,
      cards,
      payments,
    },
    added,
    duplicated,
    skipped,
    budgetsUpdated,
    cardsAdded,
    cardsInferred,
    paymentsAdded,
    recurringsAdded,
  }
}

type MessageInput = Pick<ImportOutcome, 'added' | 'duplicated' | 'skipped' | 'budgetsUpdated'> &
  Partial<Pick<ImportOutcome, 'cardsAdded' | 'cardsInferred' | 'paymentsAdded' | 'recurringsAdded'>>

export function importMessage(result: MessageInput): string {
  const cards = result.cardsAdded ?? 0
  const rules = result.recurringsAdded ?? 0
  const payments = result.paymentsAdded ?? 0
  const extra: string[] = []
  if (cards === 1) extra.push('1 tarjeta nueva')
  else if (cards > 1) extra.push(`${cards} tarjetas nuevas`)
  if (rules === 1) extra.push('1 gasto fijo nuevo')
  else if (rules > 1) extra.push(`${rules} gastos fijos nuevos`)
  if (payments === 1) extra.push('1 pago de tarjeta nuevo')
  else if (payments > 1) extra.push(`${payments} pagos de tarjeta nuevos`)
  if (result.budgetsUpdated) extra.push('presupuesto actualizado')

  const rowsEmpty = result.added === 0 && result.duplicated === 0 && result.skipped === 0
  if (rowsEmpty && extra.length === 0) return 'El archivo no traía movimientos nuevos.'

  const parts: string[] = []
  if (!rowsEmpty) {
    if (result.added === 1) parts.push('1 movimiento nuevo')
    else if (result.added > 1) parts.push(`${result.added} movimientos nuevos`)
    else parts.push('Sin movimientos nuevos')
    if (result.duplicated === 1) parts.push('1 ya estaba')
    else if (result.duplicated > 1) parts.push(`${result.duplicated} ya estaban`)
    if (result.skipped === 1) parts.push('1 fila no se pudo leer')
    else if (result.skipped > 1) parts.push(`${result.skipped} filas no se pudieron leer`)
  }
  parts.push(...extra)
  const text = parts.map((part) => part.charAt(0).toLocaleUpperCase('es-MX') + part.slice(1)).join('. ') + '.'
  return (result.cardsInferred ?? 0) > 0 ? `${text} Revisa el corte y el pago de las tarjetas nuevas.` : text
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

function textOf(value: unknown): string {
  return value == null ? '' : readText(String(value))
}

function parseDay(value: unknown, fallback: number | null): number | null {
  if (value == null) return fallback
  const text = String(value).trim()
  if (text === '') return fallback
  const day = Number(text)
  if (!Number.isInteger(day) || day < 1 || day > 31) return null
  return day
}

function parseBool(value: unknown, fallback: boolean): boolean {
  if (value == null) return fallback
  if (typeof value === 'boolean') return value
  const text = normalizeKey(String(value))
  if (['si', 'sí', 'true', '1', 'activo', 'yes'].includes(text)) return true
  if (['no', 'false', '0', 'pausado', 'inactivo'].includes(text)) return false
  return fallback
}

function parseMes(value: unknown): string | null {
  if (value == null) return null
  const match = String(value).trim().match(/^(\d{4})-(\d{2})/)
  if (!match) return null
  const month = Number(match[2])
  if (month < 1 || month > 12) return null
  return `${match[1]}-${match[2]}`
}

export function movementFromRow(row: Record<string, unknown>): ParsedMovement | null {
  const fecha = parseFecha(pick(row, ['fecha', 'date', 'dia']))
  const tipo = parseTipo(pick(row, ['tipo', 'type']))
  const categoria = textOf(pick(row, ['categoria', 'category']))
  const monto = parseMonto(pick(row, ['monto', 'importe', 'amount', 'cantidad']))
  const nota = textOf(pick(row, ['nota', 'notas', 'note', 'descripcion']))
  const tarjeta = textOf(pick(row, ['tarjeta', 'card']))
  const metodo = parseMetodo(pick(row, ['metodo', 'metodo de pago', 'payment'])) ?? (tarjeta ? 'tarjeta' : 'efectivo')
  if (!fecha || !tipo || !categoria || monto == null || monto <= 0) return null
  return { fecha, tipo, categoria, monto: roundMoney(monto), nota, metodo, tarjeta: metodo === 'tarjeta' ? tarjeta : '' }
}

export function budgetFromRow(row: Record<string, unknown>): Budget | null {
  const categoria = textOf(pick(row, ['categoria', 'category']))
  const limite = parseMonto(pick(row, ['limite', 'limit', 'presupuesto']))
  if (!categoria || limite == null || limite < 0) return null
  return { categoria, limite: roundMoney(limite) }
}

export function monthBudgetFromRow(row: Record<string, unknown>): MonthBudget | null {
  const mes = parseMes(pick(row, ['mes', 'month']))
  const categoria = textOf(pick(row, ['categoria', 'category']))
  const limite = parseMonto(pick(row, ['limite', 'limit', 'presupuesto']))
  if (!mes || !categoria || limite == null || limite < 0) return null
  return { mes, categoria, limite: roundMoney(limite) }
}

export function cardFromRow(row: Record<string, unknown>): ParsedCard | null {
  const nombre = textOf(pick(row, ['nombre', 'tarjeta', 'name', 'card']))
  const limite = parseMonto(pick(row, ['limite', 'limit'])) ?? 0
  const corte = parseDay(pick(row, ['corte', 'dia de corte', 'cut']), 1)
  const pago = parseDay(pick(row, ['pago', 'dia de pago', 'due']), 20)
  if (!nombre || corte == null || pago == null) return null
  return { nombre, limite: roundMoney(limite), corte, pago }
}

export function paymentFromRow(row: Record<string, unknown>): ParsedPayment | null {
  const fecha = parseFecha(pick(row, ['fecha', 'date']))
  const tarjeta = textOf(pick(row, ['tarjeta', 'card', 'nombre']))
  const monto = parseMonto(pick(row, ['monto', 'importe', 'amount']))
  if (!fecha || !tarjeta || monto == null || monto <= 0) return null
  return { fecha, tarjeta, monto: roundMoney(monto) }
}

export function recurringFromRow(row: Record<string, unknown>): ParsedRecurring | null {
  const nombre = textOf(pick(row, ['nombre', 'nota', 'concepto', 'name']))
  const categoria = textOf(pick(row, ['categoria', 'category']))
  const monto = parseMonto(pick(row, ['monto', 'importe', 'amount']))
  const dia = parseDay(pick(row, ['dia', 'day']), null)
  const tarjeta = textOf(pick(row, ['tarjeta', 'card']))
  const metodo = parseMetodo(pick(row, ['metodo', 'metodo de pago'])) ?? (tarjeta ? 'tarjeta' : 'efectivo')
  if (!nombre || !categoria || monto == null || monto <= 0 || dia == null) return null
  return {
    nombre,
    categoria,
    monto: roundMoney(monto),
    dia,
    metodo,
    tarjeta: metodo === 'tarjeta' ? tarjeta : '',
    activo: parseBool(pick(row, ['activo', 'active']), true),
    ultimo: parseMes(pick(row, ['ultimo', 'last'])),
  }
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

export function cardName(cards: Card[], tarjetaId?: string): string {
  if (!tarjetaId) return ''
  return cards.find((card) => card.id === tarjetaId)?.nombre ?? ''
}

export function toCsv(movements: Movement[], cards: Card[] = []): string {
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
        metodoOf(movement),
        csvCell(cardName(cards, movement.tarjetaId)),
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
