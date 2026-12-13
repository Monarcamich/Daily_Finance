import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyImport,
  budgetStatus,
  dailySpending,
  defaultData,
  expenseHistogram,
  importMessage,
  movementFromRow,
  parseCsv,
  parseFecha,
  parseMonto,
  summarize,
  toCsv,
} from './domain.ts'

test('lee montos con peso, coma decimal y separador de miles', () => {
  assert.equal(parseMonto('$1,200.50'), 1200.5)
  assert.equal(parseMonto('1.200,50'), 1200.5)
  assert.equal(parseMonto('85,5'), 85.5)
  assert.equal(parseMonto('1,200'), 1200)
  assert.equal(parseMonto(-85), 85)
})

test('interpreta fechas de México y el serial de Excel', () => {
  assert.equal(parseFecha('12/12/2026'), '2026-12-12')
  assert.equal(parseFecha('02/13/2026'), '2026-02-13')
  assert.equal(parseFecha('2026-12-12'), '2026-12-12')
  assert.equal(parseFecha(25569), '1970-01-01')
  assert.equal(parseFecha('31/02/2026'), null)
})

test('el csv conserva comas, comillas y no evalúa fórmulas', () => {
  const data = defaultData()
  data.movements.push({
    id: 'a',
    fecha: '2026-12-12',
    tipo: 'gasto',
    categoria: 'Comida',
    monto: 85,
    nota: 'Tacos, "dobles"',
  })
  data.movements.push({
    id: 'b',
    fecha: '2026-12-11',
    tipo: 'ingreso',
    categoria: 'Mesada',
    monto: 500,
    nota: '=1+1',
  })
  const csv = toCsv(data.movements)
  const table = parseCsv(csv)
  assert.deepEqual(table.headers, ['fecha', 'tipo', 'categoria', 'monto', 'nota', 'metodo', 'tarjeta'])
  const rows = table.rows.map((row) => movementFromRow(row))
  assert.equal(rows[0]?.nota, '=1+1')
  assert.equal(rows[1]?.nota, 'Tacos, "dobles"')
  assert.equal(rows[1]?.monto, 85)
})

test('acepta csv separado por punto y coma', () => {
  const table = parseCsv('fecha;tipo;categoria;monto;nota\n12/12/2026;gasto;comida;85,50;Tacos\n')
  const row = movementFromRow(table.rows[0])
  assert.equal(row?.fecha, '2026-12-12')
  assert.equal(row?.categoria, 'comida')
  assert.equal(row?.monto, 85.5)
})

test('no duplica un movimiento idéntico y actualiza el presupuesto', () => {
  let n = 0
  const current = defaultData()
  const row = {
    fecha: '2026-12-12',
    tipo: 'gasto' as const,
    categoria: 'comida',
    monto: 85,
    nota: 'Tacos',
    metodo: 'efectivo' as const,
    tarjeta: '',
  }
  const first = applyImport(current, [row, null], [{ categoria: 'Comida', limite: 2000 }], () => `id-${n++}`)
  assert.equal(first.added, 1)
  assert.equal(first.skipped, 1)
  assert.equal(first.budgetsUpdated, true)
  assert.equal(first.data.movements[0]?.categoria, 'Comida')
  assert.equal(first.data.budgets.find((budget) => budget.categoria === 'Comida')?.limite, 2000)

  const second = applyImport(first.data, [row], null, () => `id-${n++}`)
  assert.equal(second.added, 0)
  assert.equal(second.duplicated, 1)
  assert.equal(second.data.movements.length, 1)
})

test('el saldo del mes no mezcla otros meses y hoy es el día real', () => {
  const data = defaultData()
  data.movements.push(
    { id: '1', fecha: '2026-12-12', tipo: 'gasto', categoria: 'Comida', monto: 85, nota: '' },
    { id: '2', fecha: '2026-12-12', tipo: 'ingreso', categoria: 'Mesada', monto: 800, nota: '' },
    { id: '3', fecha: '2026-11-30', tipo: 'gasto', categoria: 'Casa', monto: 1000, nota: '' },
    { id: '4', fecha: '2026-12-11', tipo: 'gasto', categoria: 'Comida', monto: 15, nota: '' },
  )
  const summary = summarize(data, '2026-12', '2026-12-12')
  assert.equal(summary.ingresos, 800)
  assert.equal(summary.gastos, 100)
  assert.equal(summary.saldo, 700)
  assert.equal(summary.hoy, 85)
  assert.deepEqual(summary.byCategory, [
    { categoria: 'Comida', monto: 100 },
  ])
})

test('el gasto diario y el histograma usan solo los gastos del mes', () => {
  const data = defaultData()
  data.movements.push(
    { id: '1', fecha: '2026-12-12', tipo: 'gasto', categoria: 'Comida', monto: 85, nota: '' },
    { id: '2', fecha: '2026-12-12', tipo: 'ingreso', categoria: 'Mesada', monto: 800, nota: '' },
    { id: '3', fecha: '2026-11-30', tipo: 'gasto', categoria: 'Casa', monto: 1000, nota: '' },
    { id: '4', fecha: '2026-12-11', tipo: 'gasto', categoria: 'Comida', monto: 15, nota: '' },
    { id: '5', fecha: '2026-12-02', tipo: 'gasto', categoria: 'Casa', monto: 500, nota: '' },
    { id: '6', fecha: '2026-12-03', tipo: 'gasto', categoria: 'Ocio', monto: 200, nota: '' },
  )
  const days = dailySpending(data, '2026-12')
  assert.equal(days.length, 31)
  assert.equal(days[0]?.monto, 0)
  assert.equal(days[10]?.monto, 15)
  assert.equal(days[11]?.monto, 85)
  assert.deepEqual(expenseHistogram(data.movements.filter((movement) => movement.fecha.startsWith('2026-12'))), [
    { label: 'Menos de $50', count: 1 },
    { label: '$50 a $200', count: 1 },
    { label: '$200 a $500', count: 1 },
    { label: '$500 o más', count: 1 },
  ])
})

test('describe el presupuesto y el resultado de importar', () => {
  assert.match(budgetStatus(400, 2000), /Te quedan/)
  assert.match(budgetStatus(2500, 2000), /Te pasaste/)
  assert.equal(budgetStatus(10, 0), 'Sin límite')
  assert.equal(importMessage({ added: 2, duplicated: 1, skipped: 0, budgetsUpdated: true }), '2 movimientos nuevos. 1 ya estaba. Presupuesto actualizado.')
  assert.equal(importMessage({ added: 0, duplicated: 0, skipped: 0, budgetsUpdated: false }), 'El archivo no traía movimientos nuevos.')
})
