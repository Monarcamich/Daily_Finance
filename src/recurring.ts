import {
  dayInMonth,
  movementKey,
  roundMoney,
  shiftMonth,
  type FinanceData,
  type Movement,
  type Recurring,
} from './domain.ts'

export interface RecurringResult {
  data: FinanceData
  created: number
}

const MAX_CATCH_UP_MONTHS = 36

// Anota los gastos fijos cuyo día ya llegó. Cada regla recuerda el último mes
// que revisó, así un movimiento borrado a mano no vuelve a aparecer.
export function applyRecurring(
  data: FinanceData,
  today: string,
  createId?: () => string,
): RecurringResult {
  const currentKey = today.slice(0, 7)
  const seen = new Set(data.movements.map(movementKey))
  const added: Movement[] = []
  let changed = false

  const recurrings = data.recurrings.map((rule): Recurring => {
    if (!rule.activo) return rule
    let ultimo = rule.ultimo
    for (let step = 0; step < MAX_CATCH_UP_MONTHS; step += 1) {
      const cursor = shiftMonth(ultimo, 1)
      if (cursor > currentKey) break
      const fecha = dayInMonth(cursor, rule.dia)
      if (fecha > today) break
      const movement: Movement = {
        // Sin generador, el id sale de la regla y el mes: dos dispositivos que anoten el mismo
        // gasto fijo producen el mismo movimiento y no se duplica al sincronizar.
        id: createId ? createId() : `${rule.id}:${cursor}`,
        fecha,
        tipo: 'gasto',
        categoria: rule.categoria,
        monto: roundMoney(rule.monto),
        nota: rule.nombre,
        metodo: rule.metodo,
        ...(rule.metodo === 'tarjeta' && rule.tarjetaId ? { tarjetaId: rule.tarjetaId } : {}),
        reglaId: rule.id,
      }
      const key = movementKey(movement)
      if (!seen.has(key)) {
        seen.add(key)
        added.push(movement)
      }
      ultimo = cursor
    }
    if (ultimo === rule.ultimo) return rule
    changed = true
    return { ...rule, ultimo }
  })

  if (!changed) return { data, created: 0 }
  return {
    data: { ...data, recurrings, movements: [...data.movements, ...added] },
    created: added.length,
  }
}

// Al reactivar una regla pausada no se cobran los meses en pausa.
export function resumeRule(rule: Recurring, today: string): Recurring {
  const previous = shiftMonth(today.slice(0, 7), -1)
  return { ...rule, activo: true, ultimo: rule.ultimo > previous ? rule.ultimo : previous }
}

export function newRule(
  fields: Omit<Recurring, 'id' | 'activo' | 'ultimo'>,
  today: string,
  start: 'este' | 'proximo',
  id: string,
): Recurring {
  const currentKey = today.slice(0, 7)
  return {
    ...fields,
    id,
    activo: true,
    ultimo: start === 'este' ? shiftMonth(currentKey, -1) : currentKey,
  }
}
