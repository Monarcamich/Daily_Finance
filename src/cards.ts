import {
  dayInMonth,
  daysBetween,
  roundMoney,
  shiftMonth,
  type Card,
  type CardPayment,
  type FinanceData,
  type Movement,
} from './domain.ts'

export interface CardSummary {
  card: Card
  deuda: number
  disponible: number | null
  uso: number
  cicloActual: number
  estado: number
  corteAnterior: string
  proximoCorte: string
  pagoLimite: string
  diasParaCorte: number
  diasParaPago: number
}

export function cardMovements(data: FinanceData, tarjetaId: string): Movement[] {
  return data.movements.filter(
    (movement) => movement.tipo === 'gasto' && movement.metodo === 'tarjeta' && movement.tarjetaId === tarjetaId,
  )
}

export function cardPayments(data: FinanceData, tarjetaId: string): CardPayment[] {
  return data.payments
    .filter((payment) => payment.tarjetaId === tarjetaId)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id))
}

function sum(items: Array<{ monto: number }>): number {
  return roundMoney(items.reduce((total, item) => total + item.monto, 0))
}

// Un cargo hecho el día del corte entra al estado de cuenta que cierra ese día.
export function cutDates(card: Card, today: string): { previous: string; last: string; next: string } {
  const key = today.slice(0, 7)
  const thisMonth = dayInMonth(key, card.corte)
  const last = thisMonth <= today ? thisMonth : dayInMonth(shiftMonth(key, -1), card.corte)
  const lastKey = last.slice(0, 7)
  return {
    previous: dayInMonth(shiftMonth(lastKey, -1), card.corte),
    last,
    next: dayInMonth(shiftMonth(lastKey, 1), card.corte),
  }
}

export function dueDate(card: Card, cutDate: string): string {
  const key = cutDate.slice(0, 7)
  const dueKey = card.pago > card.corte ? key : shiftMonth(key, 1)
  return dayInMonth(dueKey, card.pago)
}

export function summarizeCard(data: FinanceData, card: Card, today: string): CardSummary {
  const purchases = cardMovements(data, card.id).filter((movement) => movement.fecha <= today)
  const paid = sum(cardPayments(data, card.id).filter((payment) => payment.fecha <= today))
  const deuda = roundMoney(sum(purchases) - paid)
  const { previous, last, next } = cutDates(card, today)
  const cicloActual = sum(purchases.filter((movement) => movement.fecha > last))
  const estado = sum(purchases.filter((movement) => movement.fecha > previous && movement.fecha <= last))
  const pagoLimite = dueDate(card, last)
  return {
    card,
    deuda,
    disponible: card.limite > 0 ? roundMoney(card.limite - deuda) : null,
    uso: card.limite > 0 ? deuda / card.limite : 0,
    cicloActual,
    estado,
    corteAnterior: last,
    proximoCorte: next,
    pagoLimite,
    diasParaCorte: daysBetween(today, next),
    diasParaPago: daysBetween(today, pagoLimite),
  }
}

export function removeCard(data: FinanceData, tarjetaId: string): { data: FinanceData; error: string | null } {
  if (cardMovements(data, tarjetaId).length > 0) {
    return { data, error: 'Tiene compras anotadas. Cámbialas de método antes de quitarla.' }
  }
  if (data.recurrings.some((rule) => rule.tarjetaId === tarjetaId)) {
    return { data, error: 'Un gasto fijo la usa. Cambia o borra ese gasto fijo primero.' }
  }
  return {
    data: {
      ...data,
      cards: data.cards.filter((card) => card.id !== tarjetaId),
      payments: data.payments.filter((payment) => payment.tarjetaId !== tarjetaId),
    },
    error: null,
  }
}
