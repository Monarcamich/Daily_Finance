import { useState } from 'react'
import { Confirm } from './Confirm'
import { Sheet } from './Sheet'
import {
  addBudget,
  budgetCategories,
  budgetedCategories,
  budgetStatus,
  effectiveLimit,
  formatMoney,
  monthLabel,
  parseMonto,
  removeBudget,
  roundMoney,
  setFixedLimit,
  setMonthLimit,
  type FinanceData,
} from './domain'

type Scope = 'fijo' | 'mes'

const OTHER = '__otra__'

interface BudgetPanelProps {
  data: FinanceData
  month: string
  spent: Map<string, number>
  onChange: (data: FinanceData) => void
}

function validTyping(raw: string): boolean {
  return raw === '' || /^\d*([.,]\d{0,2})?$/.test(raw)
}

export function BudgetPanel({ data, month, spent, onChange }: BudgetPanelProps) {
  const [scope, setScope] = useState<Scope>('fijo')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [pick, setPick] = useState('')
  const [custom, setCustom] = useState('')
  const [amount, setAmount] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [toDrop, setToDrop] = useState<{ categoria: string; kind: 'presupuesto' | 'mes' } | null>(null)
  const label = monthLabel(month)

  const listed = budgetedCategories(data, month)
  const available = budgetCategories(data).filter((categoria) => !listed.includes(categoria))
  const choice = pick && (pick === OTHER || available.includes(pick)) ? pick : available[0] ?? OTHER

  function draftKey(categoria: string) {
    return `${scope}:${month}:${categoria}`
  }

  function shown(categoria: string, fixed: number, own: number | null) {
    const key = draftKey(categoria)
    if (Object.prototype.hasOwnProperty.call(drafts, key)) return drafts[key]
    const value = scope === 'fijo' ? fixed : own
    return value != null && (value > 0 || scope === 'mes') ? String(value) : ''
  }

  function onLimit(categoria: string, raw: string) {
    if (!validTyping(raw)) return
    setDrafts((current) => ({ ...current, [draftKey(categoria)]: raw }))
    const empty = raw === '' || raw === '.' || raw === ','
    if (scope === 'fijo') {
      if (empty) return onChange(setFixedLimit(data, categoria, 0))
      const parsed = parseMonto(raw)
      if (parsed != null) onChange(setFixedLimit(data, categoria, roundMoney(parsed)))
      return
    }
    if (empty) return onChange(setMonthLimit(data, month, categoria, null))
    const parsed = parseMonto(raw)
    if (parsed != null) onChange(setMonthLimit(data, month, categoria, roundMoney(parsed)))
  }

  function clearDraft(categoria: string) {
    const key = draftKey(categoria)
    setDrafts((current) => {
      if (!(key in current)) return current
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  function dropException(categoria: string) {
    clearDraft(categoria)
    onChange(setMonthLimit(data, month, categoria, null))
  }

  function dropBudget(categoria: string) {
    setDrafts({})
    onChange(removeBudget(data, categoria))
  }

  function onAdd() {
    const name = choice === OTHER ? custom : choice
    const result = addBudget(data, name, parseMonto(amount), scope, month)
    if (result.error) {
      setFormError(result.error)
      return
    }
    closeForm()
    onChange(result.data)
  }

  function openForm() {
    setPick('')
    setCustom('')
    setAmount('')
    setFormError(null)
    setAdding(true)
  }

  function closeForm() {
    setAdding(false)
    setFormError(null)
  }

  return (
    <section className="card budgets" aria-labelledby="budget-title">
      <div className="card-head head-row">
        <div>
          <h2 id="budget-title">Presupuesto</h2>
          <p>Pon un límite a las categorías que quieras vigilar. Uso de {label}.</p>
        </div>
        <button type="button" className="button primary" onClick={openForm}>
          + Presupuesto
        </button>
      </div>
      <div className="scope" role="group" aria-label="Dónde se aplica el límite que escribas">
        <button type="button" aria-pressed={scope === 'fijo'} onClick={() => setScope('fijo')}>
          Todos los meses
        </button>
        <button type="button" aria-pressed={scope === 'mes'} onClick={() => setScope('mes')}>
          Solo {label}
        </button>
      </div>
      <p className="scope-note">
        {scope === 'fijo'
          ? 'Un presupuesto nuevo se repite cada mes, salvo en los meses que tengan uno propio.'
          : 'Un límite solo de este mes manda sobre el fijo. Vacío regresa al fijo.'}
      </p>
      {listed.length === 0 ? (
        <p className="empty">Todavía no tienes presupuestos. Toca “+ Presupuesto” para crear el primero.</p>
      ) : (
        <ul className="budget-list">
          {listed.map((categoria) => {
            const fixed = data.budgets.find((budget) => budget.categoria === categoria)?.limite ?? 0
            const own = data.monthBudgets.find((budget) => budget.mes === month && budget.categoria === categoria)
            const { limite, propio } = effectiveLimit(data, month, categoria)
            const used = spent.get(categoria) ?? 0
            const ratio = limite > 0 ? used / limite : 0
            const status = limite <= 0 ? 'none' : used > limite ? 'over' : ratio >= 0.8 ? 'warn' : 'ok'
            const note = budgetStatus(used, limite)
            return (
              <li key={categoria}>
                <div className="budget-top">
                  <span>{categoria}</span>
                  <span>{limite > 0 ? `${formatMoney(used)} de ${formatMoney(limite)}` : formatMoney(used)}</span>
                </div>
                {limite > 0 ? (
                  <div
                    className="track"
                    role="meter"
                    aria-label={`Uso de ${categoria}`}
                    aria-valuemin={0}
                    aria-valuemax={Math.max(limite, used)}
                    aria-valuenow={used}
                    aria-valuetext={note}
                  >
                    <div className={`fill ${status}`} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
                  </div>
                ) : null}
                <div className="budget-meta">
                  <p className={`budget-note ${status}`}>
                    {note}
                    {propio ? <span className="tag">Solo este mes</span> : null}
                  </p>
                  <div className="budget-tools">
                    {scope === 'mes' && own ? (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => setToDrop({ categoria, kind: 'mes' })}
                      >
                        Quitar
                      </button>
                    ) : null}
                    {scope === 'fijo' ? (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => setToDrop({ categoria, kind: 'presupuesto' })}
                      >
                        Quitar presupuesto
                      </button>
                    ) : null}
                    <label className="budget-edit">
                      <span>{scope === 'fijo' ? 'Límite' : 'Este mes'}</span>
                      <span className="money-input">
                        <span aria-hidden="true">$</span>
                        <input
                          aria-label={`${scope === 'fijo' ? 'Límite fijo' : `Límite de ${label}`} de ${categoria}`}
                          inputMode="decimal"
                          placeholder={scope === 'mes' && fixed > 0 ? String(fixed) : 'Sin límite'}
                          value={shown(categoria, fixed, own?.limite ?? null)}
                          onChange={(event) => onLimit(categoria, event.target.value)}
                          onBlur={() => clearDraft(categoria)}
                        />
                      </span>
                    </label>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {toDrop ? (
        <Confirm
          title={toDrop.kind === 'mes' ? '¿Quitar el límite de este mes?' : '¿Quitar este presupuesto?'}
          message={
            toDrop.kind === 'mes'
              ? `Se quitará el límite de ${label} para ${toDrop.categoria}. Ese mes volverá a usar el límite fijo, si lo hay.`
              : `Se quitará el presupuesto de ${toDrop.categoria}, incluidos los límites propios de cada mes. Tus movimientos no cambian.`
          }
          confirmLabel="Quitar"
          onConfirm={() => {
            if (toDrop.kind === 'mes') dropException(toDrop.categoria)
            else dropBudget(toDrop.categoria)
            setToDrop(null)
          }}
          onCancel={() => setToDrop(null)}
        />
      ) : null}
      {adding ? (
        <Sheet
          title="Nuevo presupuesto"
          titleId="budget-new-title"
          submitLabel="Agregar"
          error={formError}
          onClose={closeForm}
          onSubmit={onAdd}
        >
          <p className="hint">
            {scope === 'fijo'
              ? 'Se repite cada mes.'
              : `Solo vale en ${label}.`}
          </p>
          <label className="field">
            Categoría
            <select
              value={choice}
              onChange={(event) => {
                setPick(event.target.value)
                setFormError(null)
              }}
            >
              {available.map((categoria) => (
                <option key={categoria} value={categoria}>
                  {categoria}
                </option>
              ))}
              <option value={OTHER}>Otra categoría…</option>
            </select>
          </label>
          {choice === OTHER ? (
            <label className="field">
              Nombre
              <input
                autoFocus
                value={custom}
                maxLength={28}
                placeholder="Ej. Mascotas"
                onChange={(event) => {
                  setCustom(event.target.value)
                  setFormError(null)
                }}
              />
            </label>
          ) : null}
          <label className="field">
            {scope === 'fijo' ? 'Límite mensual' : `Límite de ${label}`}
            <input
              inputMode="decimal"
              value={amount}
              placeholder="$ 0.00"
              onChange={(event) => {
                if (!validTyping(event.target.value)) return
                setAmount(event.target.value)
                setFormError(null)
              }}
            />
          </label>
        </Sheet>
      ) : null}
    </section>
  )
}
