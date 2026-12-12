import { defaultData, roundMoney, sameName, type Budget, type FinanceData, type Movement, type MovementType } from './domain'

const KEY = 'mis-finanzas-v1'

function isMovement(value: unknown): value is Movement {
  if (!value || typeof value !== 'object') return false
  const movement = value as Movement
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
  if (!value || typeof value !== 'object') return false
  const budget = value as Budget
  return (
    typeof budget.categoria === 'string' &&
    budget.categoria.trim() !== '' &&
    typeof budget.limite === 'number' &&
    Number.isFinite(budget.limite) &&
    budget.limite >= 0
  )
}

function mergeBudgets(saved: Budget[]): Budget[] {
  const merged = defaultData().budgets.map((budget) => {
    const found = saved.find((item) => sameName(item.categoria, budget.categoria))
    return found ? { categoria: budget.categoria, limite: roundMoney(found.limite) } : budget
  })
  for (const item of saved) {
    if (merged.some((budget) => sameName(budget.categoria, item.categoria))) continue
    merged.push({ categoria: item.categoria.trim(), limite: roundMoney(item.limite) })
  }
  return merged
}

export function loadData(): FinanceData {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return defaultData()
    const parsed = JSON.parse(raw) as { movements?: unknown; budgets?: unknown }
    if (!Array.isArray(parsed.movements) || !Array.isArray(parsed.budgets)) return defaultData()
    return {
      movements: parsed.movements.filter(isMovement).map((movement) => ({
        ...movement,
        tipo: movement.tipo as MovementType,
        monto: roundMoney(movement.monto),
        nota: movement.nota,
      })),
      budgets: mergeBudgets(parsed.budgets.filter(isBudget)),
    }
  } catch {
    return defaultData()
  }
}

export function saveData(data: FinanceData) {
  localStorage.setItem(KEY, JSON.stringify(data))
}
