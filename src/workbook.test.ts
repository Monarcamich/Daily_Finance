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
  data.budgets = data.budgets.map((budget) => (budget.categoria === 'Comida' ? { ...budget, limite: 2000 } : budget))
  const bytes = buildWorkbook(data)
  const parsed = readFinanceFile(bytes, 'mis-finanzas.xlsx')
  const outcome = applyImport(defaultData(), parsed.movements, parsed.budgets, () => 'nuevo')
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
  const outcome = applyImport(defaultData(), parsed.movements, parsed.budgets, () => 'nuevo')
  assert.equal(outcome.added, 0)
  assert.equal(outcome.data.movements.length, 0)
})
