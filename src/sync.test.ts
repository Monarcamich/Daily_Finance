import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultData, type FinanceData } from './domain.ts'
import { applyRecurring } from './recurring.ts'
import { canonicalJson, extractBackup, isEmptyData, toBackupJson, toCloudPayload } from './sync.ts'

function sample(): FinanceData {
  return {
    ...defaultData(),
    movements: [
      { id: 'a', fecha: '2026-12-01', tipo: 'gasto', categoria: 'Comida', monto: 85.5, nota: 'Tacos', metodo: 'efectivo' },
    ],
    budgets: [{ categoria: 'Comida', limite: 2000 }],
  }
}

test('dos datos iguales dan el mismo texto aunque cambie el orden de las llaves', () => {
  const a = { x: 1, y: { b: 2, a: [1, { d: 4, c: 3 }] } }
  const b = { y: { a: [1, { c: 3, d: 4 }], b: 2 }, x: 1 }
  assert.equal(canonicalJson(a), canonicalJson(b))
  assert.notEqual(canonicalJson(a), canonicalJson({ ...a, x: 2 }))
  assert.equal(canonicalJson({ a: 1, b: undefined }), canonicalJson({ a: 1 }))
})

test('reconoce datos vacíos', () => {
  assert.equal(isEmptyData(defaultData()), true)
  assert.equal(isEmptyData(sample()), false)
  assert.equal(isEmptyData({ ...defaultData(), cards: [{ id: 'c', nombre: 'BBVA', limite: 0, corte: 1, pago: 20 }] }), false)
})

test('el contenido para la nube no trae valores indefinidos', () => {
  const data = sample()
  data.movements[0] = { ...data.movements[0], tarjetaId: undefined }
  const payload = toCloudPayload(data)
  assert.equal(JSON.stringify(payload).includes('undefined'), false)
  assert.equal('tarjetaId' in (payload.movements as Record<string, unknown>[])[0], false)
})

test('la copia JSON se puede leer de vuelta, con o sin envoltorio', () => {
  const data = sample()
  const text = toBackupJson(data, new Date('2026-12-13T12:00:00Z'))
  assert.match(text, /"guardado": "2026-12-13T12:00:00.000Z"/)
  assert.deepEqual(extractBackup(text), JSON.parse(JSON.stringify(data)))
  assert.deepEqual(extractBackup(JSON.stringify(data)), JSON.parse(JSON.stringify(data)))
  assert.equal(extractBackup('esto no es json'), null)
})

test('un gasto fijo anotado en dos dispositivos produce el mismo movimiento', () => {
  const rule = {
    id: 'r1',
    nombre: 'Renta',
    categoria: 'Casa',
    monto: 4000,
    dia: 1,
    metodo: 'transferencia' as const,
    activo: true,
    ultimo: '2026-11',
  }
  const base: FinanceData = { ...defaultData(), recurrings: [rule] }
  const one = applyRecurring(base, '2026-12-13').data.movements
  const two = applyRecurring(base, '2026-12-13').data.movements
  assert.equal(one.length, 1)
  assert.equal(one[0].id, two[0].id)
  assert.equal(one[0].id, 'r1:2026-12')
})
