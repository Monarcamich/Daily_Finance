import assert from 'node:assert/strict'
import test from 'node:test'
import { summarizeCard, cutDates, dueDate, removeCard } from './cards.ts'
import { availableMonths, compareCategories, monthTotals, percentChange } from './compare.ts'
import {
  addBudget,
  applyImport,
  budgetedCategories,
  categoriesFor,
  removeBudget,
  dayInMonth,
  defaultData,
  effectiveLimit,
  importMessage,
  metodoOf,
  movementFromRow,
  parseCsv,
  parseMetodo,
  setFixedLimit,
  setMonthLimit,
  spentByMetodo,
  toCsv,
  type Card,
  type FinanceData,
  type Recurring,
} from './domain.ts'
import { applyRecurring, newRule, resumeRule } from './recurring.ts'

function seq() {
  let n = 0
  return () => `id-${n++}`
}

test('el día 31 cae en el último día de los meses cortos', () => {
  assert.equal(dayInMonth('2026-02', 31), '2026-02-28')
  assert.equal(dayInMonth('2028-02', 31), '2028-02-29')
  assert.equal(dayInMonth('2026-12', 31), '2026-12-31')
  assert.equal(dayInMonth('2026-12', 1), '2026-12-01')
})

test('el límite de un mes manda sobre el fijo y quitarlo regresa al fijo', () => {
  let data = setFixedLimit(defaultData(), 'Ocio', 500)
  assert.deepEqual(effectiveLimit(data, '2026-12', 'ocio'), { limite: 500, propio: false })
  data = setMonthLimit(data, '2026-12', 'Ocio', 900)
  assert.deepEqual(effectiveLimit(data, '2026-12', 'Ocio'), { limite: 900, propio: true })
  assert.deepEqual(effectiveLimit(data, '2026-11', 'Ocio'), { limite: 500, propio: false })
  data = setMonthLimit(data, '2026-12', 'Ocio', 0)
  assert.deepEqual(effectiveLimit(data, '2026-12', 'Ocio'), { limite: 0, propio: true })
  data = setMonthLimit(data, '2026-12', 'Ocio', null)
  assert.deepEqual(effectiveLimit(data, '2026-12', 'Ocio'), { limite: 500, propio: false })
  assert.equal(data.monthBudgets.length, 0)
})

test('no hay presupuestos de fábrica: la persona crea los suyos', () => {
  const data = defaultData()
  assert.deepEqual(data.budgets, [])
  assert.deepEqual(budgetedCategories(data, '2026-12'), [])
})

test('crea presupuestos de categorías base o nuevas y los quita sin tocar movimientos', () => {
  const first = addBudget(defaultData(), 'comida', 2000, 'fijo', '2026-12')
  assert.equal(first.error, null)
  assert.deepEqual(first.data.budgets, [{ categoria: 'Comida', limite: 2000 }])

  const second = addBudget(first.data, '  Mascotas ', 300, 'fijo', '2026-12')
  assert.equal(second.error, null)
  assert.deepEqual(budgetedCategories(second.data, '2026-12'), ['Comida', 'Mascotas'])
  assert.ok(categoriesFor('gasto', second.data).includes('Mascotas'))

  assert.match(addBudget(second.data, 'MASCOTAS', 100, 'fijo', '2026-12').error ?? '', /ya tiene/)
  assert.match(addBudget(second.data, '   ', 100, 'fijo', '2026-12').error ?? '', /categoría/)
  assert.match(addBudget(second.data, 'Ocio', 0, 'fijo', '2026-12').error ?? '', /mayor que cero/)
  assert.match(addBudget(second.data, 'Ocio', null, 'fijo', '2026-12').error ?? '', /mayor que cero/)

  const monthly = addBudget(second.data, 'Ocio', 400, 'mes', '2026-12')
  assert.deepEqual(budgetedCategories(monthly.data, '2026-12'), ['Comida', 'Ocio', 'Mascotas'])
  assert.deepEqual(budgetedCategories(monthly.data, '2026-11'), ['Comida', 'Mascotas'])

  const withMove = {
    ...monthly.data,
    movements: [{ id: '1', fecha: '2026-12-01', tipo: 'gasto' as const, categoria: 'Mascotas', monto: 50, nota: '' }],
  }
  const removed = removeBudget(withMove, 'Mascotas')
  assert.deepEqual(budgetedCategories(removed, '2026-12'), ['Comida', 'Ocio'])
  assert.equal(removed.movements.length, 1)
  assert.equal(removeBudget(monthly.data, 'Ocio').monthBudgets.length, 0)
})

test('importar un límite en cero no crea presupuestos y quita el que había', () => {
  const base = setFixedLimit(defaultData(), 'Comida', 500)
  const rows = [
    { categoria: 'Comida', limite: 0 },
    { categoria: 'Ocio', limite: 0 },
  ]
  const outcome = applyImport(base, [], rows, seq())
  assert.deepEqual(outcome.data.budgets, [])
  assert.equal(outcome.budgetsUpdated, true)
  assert.equal(applyImport(defaultData(), [], [{ categoria: 'Ocio', limite: 0 }], seq()).budgetsUpdated, false)
})

function ruleOf(partial: Partial<Recurring> = {}): Recurring {
  return {
    id: 'r1',
    nombre: 'Renta',
    categoria: 'Casa',
    monto: 4000,
    dia: 1,
    metodo: 'transferencia',
    activo: true,
    ultimo: '2026-10',
    ...partial,
  }
}

test('anota los gastos fijos cuyo día ya llegó y no repite', () => {
  const data: FinanceData = { ...defaultData(), recurrings: [ruleOf()] }
  const first = applyRecurring(data, '2026-12-12', seq())
  assert.equal(first.created, 2)
  assert.deepEqual(
    first.data.movements.map((movement) => movement.fecha),
    ['2026-11-01', '2026-12-01'],
  )
  assert.equal(first.data.movements[0]?.reglaId, 'r1')
  assert.equal(first.data.movements[0]?.nota, 'Renta')
  assert.equal(first.data.recurrings[0]?.ultimo, '2026-12')

  const again = applyRecurring(first.data, '2026-12-12', seq())
  assert.equal(again.created, 0)
  assert.equal(again.data, first.data)
})

test('un fijo cuyo día no ha llegado espera y uno borrado a mano no regresa', () => {
  const data: FinanceData = { ...defaultData(), recurrings: [ruleOf({ dia: 20, ultimo: '2026-11' })] }
  const waiting = applyRecurring(data, '2026-12-12', seq())
  assert.equal(waiting.created, 0)
  assert.equal(waiting.data.recurrings[0]?.ultimo, '2026-11')
  const arrived = applyRecurring(waiting.data, '2026-12-20', seq())
  assert.equal(arrived.created, 1)
  assert.equal(arrived.data.movements[0]?.fecha, '2026-12-20')

  const deleted = { ...arrived.data, movements: [] }
  assert.equal(applyRecurring(deleted, '2026-12-21', seq()).created, 0)
})

test('un fijo del 31 cae el 28 en febrero y una regla pausada no corre', () => {
  const data: FinanceData = { ...defaultData(), recurrings: [ruleOf({ dia: 31, ultimo: '2027-01' })] }
  const result = applyRecurring(data, '2027-02-28', seq())
  assert.equal(result.data.movements[0]?.fecha, '2027-02-28')
  const paused: FinanceData = { ...defaultData(), recurrings: [ruleOf({ activo: false })] }
  assert.equal(applyRecurring(paused, '2026-12-12', seq()).created, 0)
})

test('reactivar una regla no cobra los meses en pausa y una nueva puede empezar el próximo mes', () => {
  assert.equal(resumeRule(ruleOf({ activo: false, ultimo: '2026-06' }), '2026-12-12').ultimo, '2026-11')
  assert.equal(resumeRule(ruleOf({ activo: false, ultimo: '2026-12' }), '2026-12-12').ultimo, '2026-12')
  const fields = { nombre: 'Gym', categoria: 'Salud', monto: 500, dia: 5, metodo: 'efectivo' as const }
  assert.equal(newRule(fields, '2026-12-12', 'este', 'x').ultimo, '2026-11')
  assert.equal(newRule(fields, '2026-12-12', 'proximo', 'x').ultimo, '2026-12')
  const next = { ...defaultData(), recurrings: [newRule(fields, '2026-12-12', 'proximo', 'x')] }
  assert.equal(applyRecurring(next, '2026-12-12', seq()).created, 0)
})

test('un fijo no duplica un movimiento idéntico que ya existe', () => {
  const data: FinanceData = {
    ...defaultData(),
    recurrings: [ruleOf({ ultimo: '2026-11' })],
    movements: [
      { id: 'a', fecha: '2026-12-01', tipo: 'gasto', categoria: 'Casa', monto: 4000, nota: 'Renta', metodo: 'transferencia' },
    ],
  }
  const result = applyRecurring(data, '2026-12-12', seq())
  assert.equal(result.created, 0)
  assert.equal(result.data.movements.length, 1)
  assert.equal(result.data.recurrings[0]?.ultimo, '2026-12')
})

const card: Card = { id: 'c1', nombre: 'BBVA', limite: 10000, corte: 28, pago: 18 }

function withCard(): FinanceData {
  return {
    ...defaultData(),
    cards: [card],
    movements: [
      { id: '1', fecha: '2026-11-20', tipo: 'gasto', categoria: 'Ocio', monto: 300, nota: 'Viejo', metodo: 'tarjeta', tarjetaId: 'c1' },
      { id: '2', fecha: '2026-11-28', tipo: 'gasto', categoria: 'Comida', monto: 1000, nota: 'Día del corte', metodo: 'tarjeta', tarjetaId: 'c1' },
      { id: '3', fecha: '2026-12-05', tipo: 'gasto', categoria: 'Ocio', monto: 450, nota: 'Cine', metodo: 'tarjeta', tarjetaId: 'c1' },
      { id: '4', fecha: '2026-12-06', tipo: 'gasto', categoria: 'Comida', monto: 90, nota: 'Efectivo', metodo: 'efectivo' },
    ],
    payments: [{ id: 'p1', tarjetaId: 'c1', fecha: '2026-12-02', monto: 300 }],
  }
}

test('calcula corte, pago límite y fechas de la tarjeta', () => {
  assert.deepEqual(cutDates(card, '2026-12-12'), { previous: '2026-10-28', last: '2026-11-28', next: '2026-12-28' })
  assert.deepEqual(cutDates(card, '2026-12-28'), { previous: '2026-11-28', last: '2026-12-28', next: '2027-01-28' })
  assert.equal(dueDate(card, '2026-11-28'), '2026-12-18')
  assert.equal(dueDate({ ...card, corte: 5, pago: 25 }, '2026-12-05'), '2026-12-25')
})

test('resume lo que debes, el estado anterior y el ciclo actual', () => {
  const summary = summarizeCard(withCard(), card, '2026-12-12')
  assert.equal(summary.deuda, 1450)
  assert.equal(summary.disponible, 8550)
  assert.equal(summary.estado, 1300)
  assert.equal(summary.cicloActual, 450)
  assert.equal(summary.pagoLimite, '2026-12-18')
  assert.equal(summary.proximoCorte, '2026-12-28')
  assert.equal(summary.diasParaCorte, 16)
  assert.equal(summary.diasParaPago, 6)
})

test('una tarjeta sin límite no inventa disponible y no se quita con compras', () => {
  const noLimit = { ...card, limite: 0 }
  assert.equal(summarizeCard(withCard(), noLimit, '2026-12-12').disponible, null)
  assert.match(removeCard(withCard(), 'c1').error ?? '', /compras/)
  const clean: FinanceData = { ...defaultData(), cards: [card], payments: [{ id: 'p', tarjetaId: 'c1', fecha: '2026-12-01', monto: 1 }] }
  const removed = removeCard(clean, 'c1')
  assert.equal(removed.error, null)
  assert.equal(removed.data.cards.length, 0)
  assert.equal(removed.data.payments.length, 0)
})

test('el pago de tarjeta no cambia el gasto del mes', () => {
  const data = withCard()
  const totals = monthTotals(data, ['2026-12'], '2026-12-12')[0]
  assert.equal(totals?.gastos, 540)
  assert.deepEqual(spentByMetodo(data, '2026-12'), [
    { metodo: 'tarjeta', monto: 450 },
    { metodo: 'efectivo', monto: 90 },
  ])
})

test('compara meses elegidos por categoría y calcula el cambio', () => {
  const data = withCard()
  const totals = monthTotals(data, ['2026-11', '2026-12'], '2026-12-12')
  assert.deepEqual(
    totals.map((row) => row.gastos),
    [1300, 540],
  )
  const rows = compareCategories(data, ['2026-11', '2026-12'])
  assert.deepEqual(rows[0], { categoria: 'Comida', montos: [1000, 90] })
  assert.deepEqual(rows[1], { categoria: 'Ocio', montos: [300, 450] })
  assert.equal(percentChange(1300, 540), -58)
  assert.equal(percentChange(0, 540), null)
  assert.ok(availableMonths(data, '2026-12-12').includes('2026-11'))
  assert.equal(availableMonths(data, '2026-12-12').at(-1), '2026-12')
})

test('el csv guarda método y tarjeta, y lee archivos viejos sin esas columnas', () => {
  const csv = toCsv(withCard().movements, [card])
  const table = parseCsv(csv)
  const rows = table.rows.map((row) => movementFromRow(row))
  const cine = rows.find((row) => row?.nota === 'Cine')
  assert.equal(cine?.metodo, 'tarjeta')
  assert.equal(cine?.tarjeta, 'BBVA')
  assert.equal(rows.find((row) => row?.nota === 'Efectivo')?.metodo, 'efectivo')

  const old = parseCsv('fecha,tipo,categoria,monto,nota\n2026-12-12,gasto,Comida,85,Tacos\n')
  const legacy = movementFromRow(old.rows[0])
  assert.equal(legacy?.metodo, 'efectivo')
  assert.equal(legacy?.tarjeta, '')
})

test('importar una compra con tarjeta desconocida crea la tarjeta y avisa que revises el corte', () => {
  const rows = [
    {
      fecha: '2026-12-12',
      tipo: 'gasto' as const,
      categoria: 'Comida',
      monto: 85,
      nota: 'Tacos',
      metodo: 'tarjeta' as const,
      tarjeta: 'Nu',
    },
  ]
  const outcome = applyImport(defaultData(), rows, null, seq())
  assert.equal(outcome.cardsAdded, 1)
  assert.equal(outcome.cardsInferred, 1)
  assert.equal(outcome.data.cards[0]?.nombre, 'Nu')
  assert.equal(outcome.data.movements[0]?.tarjetaId, outcome.data.cards[0]?.id)
  assert.match(importMessage(outcome), /Revisa el corte/)
})

test('entiende los nombres de método de pago', () => {
  assert.equal(parseMetodo('Débito'), 'debito')
  assert.equal(parseMetodo('Tarjeta de crédito'), 'tarjeta')
  assert.equal(parseMetodo('SPEI'), 'transferencia')
  assert.equal(parseMetodo('canje'), null)
  assert.equal(metodoOf({}), 'efectivo')
})
