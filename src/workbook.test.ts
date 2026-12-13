import assert from 'node:assert/strict'
import test from 'node:test'
import { applyImport, defaultData } from './domain.ts'
import { buildWorkbook, readFinanceFile } from './workbook.ts'

test('excel de ida y vuelta conserva movimientos y presupuesto', () => {
  const data = defaultData()
  data.movements.push({
    id: 'a',
    fecha: '2026-12-12',
    tipo: 'gasto',
    categoria: 'Comida',
    monto: 85.5,
    nota: 'Tacos, extra',
  })
  data.budgets = [{ categoria: 'Comida', limite: 2000 }]
  const bytes = buildWorkbook(data)
  const parsed = readFinanceFile(bytes, 'mis-finanzas.xlsx')
  const outcome = applyImport(defaultData(), parsed.movements, parsed.budgets, () => 'nuevo', parsed.extras)
  assert.equal(outcome.added, 1)
  assert.equal(outcome.data.movements[0]?.fecha, '2026-12-12')
  assert.equal(outcome.data.movements[0]?.monto, 85.5)
  assert.equal(outcome.data.movements[0]?.nota, 'Tacos, extra')
  assert.equal(outcome.data.budgets.find((budget) => budget.categoria === 'Comida')?.limite, 2000)
  assert.equal(outcome.budgetsUpdated, true)
})

test('un archivo vacío de hojas reconocibles no inventa movimientos', () => {
  const bytes = buildWorkbook(defaultData())
  const parsed = readFinanceFile(bytes, 'vacio.xlsx')
  const outcome = applyImport(defaultData(), parsed.movements, parsed.budgets, () => 'nuevo', parsed.extras)
  assert.equal(outcome.added, 0)
  assert.equal(outcome.data.movements.length, 0)
})

test('el excel de ida y vuelta conserva tarjetas, pagos, fijos y límites por mes', () => {
  let n = 0
  const id = () => `id-${n++}`
  const data = defaultData()
  data.cards = [{ id: 'c1', nombre: 'BBVA Azul', limite: 20000, corte: 28, pago: 18 }]
  data.movements = [
    { id: 'm1', fecha: '2026-12-05', tipo: 'gasto', categoria: 'Ocio', monto: 450, nota: 'Cine', metodo: 'tarjeta', tarjetaId: 'c1' },
    { id: 'm2', fecha: '2026-12-06', tipo: 'gasto', categoria: 'Comida', monto: 90, nota: 'Tacos', metodo: 'debito' },
  ]
  data.payments = [{ id: 'p1', tarjetaId: 'c1', fecha: '2026-12-10', monto: 200 }]
  data.recurrings = [
    { id: 'r1', nombre: 'Renta', categoria: 'Casa', monto: 4000, dia: 1, metodo: 'transferencia', activo: true, ultimo: '2026-12' },
    { id: 'r2', nombre: 'Netflix', categoria: 'Ocio', monto: 219, dia: 15, metodo: 'tarjeta', tarjetaId: 'c1', activo: false, ultimo: '2026-11' },
  ]
  data.monthBudgets = [{ mes: '2026-12', categoria: 'Ocio', limite: 900 }]

  const parsed = readFinanceFile(buildWorkbook(data), 'mis-finanzas.xlsx')
  const outcome = applyImport(defaultData(), parsed.movements, parsed.budgets, id, parsed.extras, '2026-12-12')

  assert.equal(outcome.data.cards.length, 1)
  assert.equal(outcome.data.cards[0]?.corte, 28)
  assert.equal(outcome.data.cards[0]?.limite, 20000)
  assert.equal(outcome.cardsInferred, 0)
  const cardId = outcome.data.cards[0]?.id
  const cine = outcome.data.movements.find((movement) => movement.nota === 'Cine')
  assert.equal(cine?.metodo, 'tarjeta')
  assert.equal(cine?.tarjetaId, cardId)
  assert.equal(outcome.data.movements.find((movement) => movement.nota === 'Tacos')?.metodo, 'debito')
  assert.equal(outcome.data.payments.length, 1)
  assert.equal(outcome.data.payments[0]?.tarjetaId, cardId)
  assert.equal(outcome.data.recurrings.length, 2)
  const netflix = outcome.data.recurrings.find((rule) => rule.nombre === 'Netflix')
  assert.equal(netflix?.activo, false)
  assert.equal(netflix?.ultimo, '2026-11')
  assert.equal(netflix?.tarjetaId, cardId)
  assert.deepEqual(outcome.data.monthBudgets, [{ mes: '2026-12', categoria: 'Ocio', limite: 900 }])

  const again = applyImport(outcome.data, parsed.movements, parsed.budgets, id, parsed.extras, '2026-12-12')
  assert.equal(again.added, 0)
  assert.equal(again.cardsAdded, 0)
  assert.equal(again.paymentsAdded, 0)
  assert.equal(again.recurringsAdded, 0)
  assert.equal(again.data.recurrings.length, 2)
  assert.equal(again.data.payments.length, 1)
})
