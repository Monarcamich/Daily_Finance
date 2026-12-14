import {
  defaultData,
  parseMetodo,
  roundMoney,
  sameName,
  type Budget,
  type Card,
  type CardPayment,
  type FinanceData,
  type Metodo,
  type Movement,
  type MonthBudget,
  type MovementType,
  type Recurring,
} from './domain'

const KEY = 'mis-finanzas-v1'

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object'
}

function isMovement(value: unknown): value is Movement {
  if (!isObject(value)) return false
  const movement = value as unknown as Movement
  return (
    typeof movement.id === 'string' &&
    typeof movement.fecha === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(movement.fecha) &&
    (movement.tipo === 'gasto' || movement.tipo === 'ingreso') &&
    typeof movement.categoria === 'string' &&
    movement.categoria.trim() !== '' &&
    typeof movement.monto === 'number' &&
    Number.isFinite(movement.monto) &&
    movement.monto > 0 &&
    typeof movement.nota === 'string'
  )
}

function isBudget(value: unknown): value is Budget {
  if (!isObject(value)) return false
  const budget = value as unknown as Budget
  return (
    typeof budget.categoria === 'string' &&
    budget.categoria.trim() !== '' &&
    typeof budget.limite === 'number' &&
    Number.isFinite(budget.limite) &&
    budget.limite >= 0
  )
}

function isMonthBudget(value: unknown): value is MonthBudget {
  if (!isBudget(value)) return false
  const mes = (value as unknown as MonthBudget).mes
  return typeof mes === 'string' && /^\d{4}-\d{2}$/.test(mes)
}

function isDay(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 31
}

function isCard(value: unknown): value is Card {
  if (!isObject(value)) return false
  const card = value as unknown as Card
  return (
    typeof card.id === 'string' &&
    typeof card.nombre === 'string' &&
    card.nombre.trim() !== '' &&
    typeof card.limite === 'number' &&
    Number.isFinite(card.limite) &&
    card.limite >= 0 &&
    isDay(card.corte) &&
    isDay(card.pago)
  )
}

function isPayment(value: unknown): value is CardPayment {
  if (!isObject(value)) return false
  const payment = value as unknown as CardPayment
  return (
    typeof payment.id === 'string' &&
    typeof payment.tarjetaId === 'string' &&
    typeof payment.fecha === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(payment.fecha) &&
    typeof payment.monto === 'number' &&
    Number.isFinite(payment.monto) &&
    payment.monto > 0
  )
}

function isRecurring(value: unknown): value is Recurring {
  if (!isObject(value)) return false
  const rule = value as unknown as Recurring
  return (
    typeof rule.id === 'string' &&
    typeof rule.nombre === 'string' &&
    rule.nombre.trim() !== '' &&
    typeof rule.categoria === 'string' &&
    rule.categoria.trim() !== '' &&
    typeof rule.monto === 'number' &&
    Number.isFinite(rule.monto) &&
    rule.monto > 0 &&
    isDay(rule.dia) &&
    typeof rule.activo === 'boolean' &&
    typeof rule.ultimo === 'string' &&
    /^\d{4}-\d{2}$/.test(rule.ultimo)
  )
}

function mergeBudgets(saved: Budget[]): Budget[] {
  // Solo se conservan los presupuestos que la persona puso. Los de límite cero que
  // dejaban las versiones anteriores eran relleno, no presupuestos.
  const merged: Budget[] = []
  for (const item of saved) {
    const limite = roundMoney(item.limite)
    if (limite <= 0 || merged.some((budget) => sameName(budget.categoria, item.categoria))) continue
    merged.push({ categoria: item.categoria.trim(), limite })
  }
  return merged
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function cleanMovement(movement: Movement): Movement {
  const metodo: Metodo = parseMetodo(movement.metodo) ?? 'efectivo'
  return {
    id: movement.id,
    fecha: movement.fecha,
    tipo: movement.tipo as MovementType,
    categoria: movement.categoria,
    monto: roundMoney(movement.monto),
    nota: movement.nota,
    metodo,
    ...(metodo === 'tarjeta' && typeof movement.tarjetaId === 'string' ? { tarjetaId: movement.tarjetaId } : {}),
    ...(typeof movement.reglaId === 'string' ? { reglaId: movement.reglaId } : {}),
  }
}

/** Valida y limpia datos de cualquier origen (localStorage, nube o copia JSON). Devuelve null si no tienen forma de datos. */
export function parseData(value: unknown): FinanceData | null {
  if (!isObject(value)) return null
  const parsed = value
  if (!Array.isArray(parsed.movements) || !Array.isArray(parsed.budgets)) return null
  return {
    movements: parsed.movements.filter(isMovement).map(cleanMovement),
    budgets: mergeBudgets(parsed.budgets.filter(isBudget)),
    monthBudgets: list(parsed.monthBudgets)
      .filter(isMonthBudget)
      .map((budget) => ({ mes: budget.mes, categoria: budget.categoria.trim(), limite: roundMoney(budget.limite) })),
    recurrings: list(parsed.recurrings)
      .filter(isRecurring)
      .map((rule) => ({
        id: rule.id,
        nombre: rule.nombre,
        categoria: rule.categoria,
        monto: roundMoney(rule.monto),
        dia: rule.dia,
        metodo: parseMetodo(rule.metodo) ?? 'efectivo',
        ...(typeof rule.tarjetaId === 'string' ? { tarjetaId: rule.tarjetaId } : {}),
        activo: rule.activo,
        ultimo: rule.ultimo,
      })),
    cards: list(parsed.cards)
      .filter(isCard)
      .map((card) => ({ ...card, limite: roundMoney(card.limite) })),
    payments: list(parsed.payments)
      .filter(isPayment)
      .map((payment) => ({ ...payment, monto: roundMoney(payment.monto) })),
  }
}

export function loadData(): FinanceData {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return defaultData()
    return parseData(JSON.parse(raw)) ?? defaultData()
  } catch {
    return defaultData()
  }
}

export function saveData(data: FinanceData) {
  localStorage.setItem(KEY, JSON.stringify(data))
}

const BEFORE_CLOUD_KEY = 'mis-finanzas-antes-de-nube'

/** Guarda lo que había en este dispositivo antes de reemplazarlo con los datos de la nube. */
export function saveLocalSnapshot(data: FinanceData) {
  try {
    localStorage.setItem(BEFORE_CLOUD_KEY, JSON.stringify({ guardado: new Date().toISOString(), data }))
  } catch {
    // Si no cabe, no se bloquea la sincronización.
  }
}
