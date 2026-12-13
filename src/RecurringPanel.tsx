import { useState } from 'react'
import { MethodFields } from './MethodFields'
import { Confirm } from './Confirm'
import { Sheet } from './Sheet'
import {
  budgetCategories,
  cardName,
  formatMoney,
  metodoLabel,
  monthLabel,
  parseMonto,
  roundMoney,
  type FinanceData,
  type Metodo,
  type Recurring,
} from './domain'
import { applyRecurring, newRule, resumeRule } from './recurring'

interface RuleDraft {
  id: string | null
  nombre: string
  monto: string
  categoria: string
  dia: string
  metodo: Metodo
  tarjetaId: string
  inicio: 'este' | 'proximo'
}

interface RecurringPanelProps {
  data: FinanceData
  today: string
  onChange: (data: FinanceData) => void
  notify: (text: string) => void
}

function describeCreated(count: number): string {
  if (count === 0) return ''
  return count === 1 ? ' Se anotó 1 gasto.' : ` Se anotaron ${count} gastos.`
}

export function RecurringPanel({ data, today, onChange, notify }: RecurringPanelProps) {
  const [draft, setDraft] = useState<RuleDraft | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<string | null>(null)

  function patch(next: RuleDraft) {
    setDraft(next)
    setError(null)
  }

  function openCreate() {
    setPending(null)
    setError(null)
    setDraft({
      id: null,
      nombre: '',
      monto: '',
      categoria: budgetCategories(data)[0] ?? 'Casa',
      dia: String(Number(today.slice(8, 10))),
      metodo: 'efectivo',
      tarjetaId: '',
      inicio: 'este',
    })
  }

  function openEdit(rule: Recurring) {
    setPending(null)
    setError(null)
    setDraft({
      id: rule.id,
      nombre: rule.nombre,
      monto: String(rule.monto),
      categoria: rule.categoria,
      dia: String(rule.dia),
      metodo: rule.metodo,
      tarjetaId: rule.tarjetaId ?? '',
      inicio: 'este',
    })
  }

  function save() {
    if (!draft) return
    const nombre = draft.nombre.trim()
    if (!nombre) return setError('Ponle un nombre, por ejemplo Renta.')
    const monto = parseMonto(draft.monto)
    if (monto == null || monto <= 0) return setError('Escribe un monto mayor que cero.')
    const dia = Number(draft.dia)
    if (!Number.isInteger(dia) || dia < 1 || dia > 31) return setError('El día va de 1 a 31.')
    if (draft.metodo === 'tarjeta' && !draft.tarjetaId) return setError('Elige la tarjeta.')
    const fields = {
      nombre,
      categoria: draft.categoria,
      monto: roundMoney(monto),
      dia,
      metodo: draft.metodo,
      ...(draft.metodo === 'tarjeta' ? { tarjetaId: draft.tarjetaId } : {}),
    }
    let next: FinanceData
    if (draft.id) {
      next = {
        ...data,
        recurrings: data.recurrings.map((rule) => {
          if (rule.id !== draft.id) return rule
          const { tarjetaId: _drop, ...rest } = rule
          void _drop
          return { ...rest, ...fields }
        }),
      }
    } else {
      next = {
        ...data,
        recurrings: [...data.recurrings, newRule(fields, today, draft.inicio, crypto.randomUUID())],
      }
    }
    const result = applyRecurring(next, today)
    onChange(result.data)
    setDraft(null)
    setError(null)
    notify(draft.id ? `Guardé el cambio.${describeCreated(result.created)}` : `Gasto fijo creado.${describeCreated(result.created)}`)
  }

  function toggle(rule: Recurring) {
    const updated = rule.activo ? { ...rule, activo: false } : resumeRule(rule, today)
    const next = { ...data, recurrings: data.recurrings.map((item) => (item.id === rule.id ? updated : item)) }
    const result = applyRecurring(next, today)
    onChange(result.data)
    if (result.created > 0) notify(describeCreated(result.created).trim())
  }

  function remove(id: string) {
    onChange({ ...data, recurrings: data.recurrings.filter((rule) => rule.id !== id) })
    setPending(null)
  }

  const pendingRule = pending ? data.recurrings.find((rule) => rule.id === pending) : undefined
  const rules = data.recurrings
    .slice()
    .sort((a, b) => a.dia - b.dia || a.nombre.localeCompare(b.nombre, 'es-MX'))
  const monthly = roundMoney(rules.filter((rule) => rule.activo).reduce((sum, rule) => sum + rule.monto, 0))

  return (
    <section className="card" aria-labelledby="fixed-title">
      <div className="card-head head-row">
        <div>
          <h2 id="fixed-title">Gastos fijos</h2>
          <p>
            Se anotan solos cuando llega el día. Si cambias uno, solo afecta a los meses que siguen.
          </p>
        </div>
        <button type="button" className="button primary" onClick={openCreate}>
          + Gasto fijo
        </button>
      </div>

      {rules.length === 0 ? (
        <div className="empty-block">
          <p>Todavía no tienes gastos fijos. Renta, internet o suscripciones son buenos candidatos.</p>
        </div>
      ) : (
        <>
          <p className="scope-note">Activos suman {formatMoney(monthly)} al mes.</p>
          <ul className="rows">
            {rules.map((rule) => (
              <li key={rule.id} className={pending === rule.id ? 'pending' : undefined}>
                <div className="row-main">
                  <strong>{rule.nombre}</strong>
                  <span className="row-sub">
                    Día {rule.dia} · {rule.categoria} ·{' '}
                    {rule.metodo === 'tarjeta'
                      ? cardName(data.cards, rule.tarjetaId) || metodoLabel(rule.metodo)
                      : metodoLabel(rule.metodo)}
                    {rule.activo ? ` · al día hasta ${monthLabel(rule.ultimo)}` : ''}
                  </span>
                </div>
                <span className="amt">{formatMoney(rule.monto)}</span>
                <span className="row-actions">
                  <button type="button" onClick={() => toggle(rule)}>
                    {rule.activo ? 'Pausar' : 'Reanudar'}
                  </button>
                  <button type="button" onClick={() => openEdit(rule)}>
                    Editar
                  </button>
                  <button type="button" onClick={() => setPending(rule.id)}>
                    Borrar
                  </button>
                </span>
                {!rule.activo ? <span className="tag row-tag">En pausa</span> : null}
              </li>
            ))}
          </ul>
        </>
      )}

      {draft ? (
        <Sheet
          title={draft.id ? 'Editar gasto fijo' : 'Nuevo gasto fijo'}
          titleId="rule-title"
          error={error}
          onClose={() => {
            setDraft(null)
            setError(null)
          }}
          onSubmit={save}
        >
          <label className="field">
            Nombre
            <input
              autoFocus
              value={draft.nombre}
              placeholder="Renta, internet, Spotify…"
              onChange={(event) => patch({ ...draft, nombre: event.target.value })}
            />
          </label>
          <label className="field">
            Monto
            <input
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={draft.monto}
              onChange={(event) => {
                const raw = event.target.value
                if (raw === '' || /^\d*([.,]\d{0,2})?$/.test(raw)) patch({ ...draft, monto: raw })
              }}
            />
          </label>
          <label className="field">
            Categoría
            <select value={draft.categoria} onChange={(event) => patch({ ...draft, categoria: event.target.value })}>
              {budgetCategories(data).map((categoria) => (
                <option key={categoria} value={categoria}>
                  {categoria}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Día del mes
            <input
              inputMode="numeric"
              autoComplete="off"
              maxLength={2}
              value={draft.dia}
              onChange={(event) => {
                const raw = event.target.value
                if (raw === '' || /^\d{1,2}$/.test(raw)) patch({ ...draft, dia: raw })
              }}
            />
            {Number(draft.dia) > 28 ? <span className="hint">En los meses más cortos cae el último día.</span> : null}
          </label>
          <MethodFields
            metodo={draft.metodo}
            tarjetaId={draft.tarjetaId}
            cards={data.cards}
            allowCredit
            onChange={(metodo, tarjetaId) => patch({ ...draft, metodo, tarjetaId })}
          />
          {draft.id ? null : (
            <label className="field">
              Empieza
              <select
                value={draft.inicio}
                onChange={(event) => patch({ ...draft, inicio: event.target.value === 'proximo' ? 'proximo' : 'este' })}
              >
                <option value="este">Este mes (si el día ya pasó, se anota hoy)</option>
                <option value="proximo">El próximo mes</option>
              </select>
            </label>
          )}
        </Sheet>
      ) : null}

      {pendingRule ? (
        <Confirm
          title="¿Borrar este gasto fijo?"
          message={`Se borrará “${pendingRule.nombre}” (${formatMoney(pendingRule.monto)} al mes) y dejará de anotarse solo. Los movimientos que ya se anotaron se quedan. No se puede deshacer.`}
          onConfirm={() => remove(pendingRule.id)}
          onCancel={() => setPending(null)}
        />
      ) : null}
    </section>
  )
}
