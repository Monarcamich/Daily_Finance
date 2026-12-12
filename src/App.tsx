import { useCallback, useEffect, useState } from 'react'
import type { ChangeEvent } from 'react'
import { AmountHistogram, DailyChart } from './Charts'
import { MovementDialog, type Draft } from './MovementDialog'
import { MonthSwitcher } from './MonthCalendar'
import {
  applyImport,
  budgetCategories,
  budgetStatus,
  categoriesFor,
  dailySpending,
  expenseHistogram,
  filterOptions,
  formatDay,
  formatMoney,
  importMessage,
  monthLabel,
  movementsInMonth,
  parseFecha,
  parseMonto,
  roundMoney,
  spentByCategory,
  summarize,
  todayISO,
  toCsv,
  type Movement,
  type MovementType,
} from './domain'
import { downloadFile } from './download'
import { loadData, saveData } from './storage'
import { applyTheme, readTheme, storeTheme, systemTheme, THEME_KEY, type Theme } from './theme'
import { buildWorkbook, readFinanceFile } from './workbook'

interface Notice {
  id: number
  text: string
}

type Panel = 'resumen' | 'movimientos' | 'presupuesto' | 'graficos'

const PANELS: { id: Panel; label: string }[] = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'movimientos', label: 'Movimientos' },
  { id: 'presupuesto', label: 'Presupuesto' },
  { id: 'graficos', label: 'Gráficos' },
]

function isTipoFilter(value: string): value is 'todos' | MovementType {
  return value === 'todos' || value === 'gasto' || value === 'ingreso'
}

export function App() {
  const today = todayISO()
  const currentMonth = today.slice(0, 7)
  const [data, setData] = useState(() => loadData())
  const [month, setMonth] = useState(currentMonth)
  const [panel, setPanel] = useState<Panel>('resumen')
  const [tipoFilter, setTipoFilter] = useState<'todos' | MovementType>('todos')
  const [category, setCategory] = useState('todas')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [limitDrafts, setLimitDrafts] = useState<Record<string, string>>({})
  const [theme, setTheme] = useState<Theme>(readTheme)

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => {
      if (!localStorage.getItem(THEME_KEY)) setTheme(systemTheme())
    }
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  function toggleTheme() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    storeTheme(next)
    setTheme(next)
  }

  useEffect(() => {
    try {
      saveData(data)
    } catch {
      setNotice({
        id: Date.now(),
        text: 'No pude guardar en este navegador. Exporta una copia para no perder los datos.',
      })
    }
  }, [data])

  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(null), 4600)
    return () => window.clearTimeout(timeout)
  }, [notice])

  useEffect(() => {
    setPendingDelete(null)
  }, [month, tipoFilter, category])

  const notify = useCallback((text: string) => {
    setNotice({ id: Date.now(), text })
  }, [])

  const closeDialog = useCallback(() => {
    setDraft(null)
    setFormError(null)
  }, [])

  const monthMovements = movementsInMonth(data, month)
  const summary = summarize(data, month, today)
  const spent = spentByCategory(data, month)
  const options = filterOptions(monthMovements, tipoFilter)
  const categoryActive = options.some((option) => option.value === category) ? category : 'todas'
  const visible = monthMovements.filter((movement) => {
    if (tipoFilter !== 'todos' && movement.tipo !== tipoFilter) return false
    if (categoryActive === 'todas') return true
    return `${movement.tipo}:${movement.categoria}` === categoryActive
  })
  const maxCategory = summary.byCategory[0]?.monto ?? 0
  const days = dailySpending(data, month)
  const bins = expenseHistogram(monthMovements)

  function openCreate() {
    setPendingDelete(null)
    setFormError(null)
    setDraft({
      id: null,
      tipo: 'gasto',
      monto: '',
      categoria: 'Comida',
      fecha: today,
      nota: '',
    })
  }

  function openEdit(movement: Movement) {
    setPendingDelete(null)
    setFormError(null)
    setDraft({
      id: movement.id,
      tipo: movement.tipo,
      monto: String(movement.monto),
      categoria: movement.categoria,
      fecha: movement.fecha,
      nota: movement.nota,
    })
  }

  function updateDraft(next: Draft) {
    if (!draft) return
    let resolved = next
    if (next.tipo !== draft.tipo) {
      const choices = categoriesFor(next.tipo, data)
      if (!choices.includes(next.categoria)) resolved = { ...next, categoria: choices[0] ?? next.categoria }
    }
    setDraft(resolved)
    setFormError(null)
  }

  function saveDraft() {
    if (!draft) return
    const monto = parseMonto(draft.monto)
    if (monto == null || monto <= 0) {
      setFormError('Escribe un monto mayor que cero.')
      return
    }
    const fecha = parseFecha(draft.fecha)
    if (!fecha) {
      setFormError('Elige una fecha válida.')
      return
    }
    const categoria = draft.categoria.trim()
    if (!categoria) {
      setFormError('Elige una categoría.')
      return
    }
    const movement: Movement = {
      id: draft.id ?? crypto.randomUUID(),
      fecha,
      tipo: draft.tipo,
      categoria,
      monto: roundMoney(monto),
      nota: draft.nota.trim(),
    }
    setData((current) => ({
      ...current,
      movements: draft.id
        ? current.movements.map((item) => (item.id === movement.id ? movement : item))
        : [...current.movements, movement],
    }))
    setMonth(fecha.slice(0, 7))
    setDraft(null)
    setFormError(null)
  }

  function remove(id: string) {
    setData((current) => ({
      ...current,
      movements: current.movements.filter((item) => item.id !== id),
    }))
    setPendingDelete(null)
  }

  function setLimit(categoria: string, limite: number) {
    setData((current) => ({
      ...current,
      budgets: current.budgets.some((budget) => budget.categoria === categoria)
        ? current.budgets.map((budget) => (budget.categoria === categoria ? { ...budget, limite } : budget))
        : [...current.budgets, { categoria, limite }],
    }))
  }

  function limitValue(categoria: string, limite: number) {
    if (Object.prototype.hasOwnProperty.call(limitDrafts, categoria)) return limitDrafts[categoria]
    return limite > 0 ? String(limite) : ''
  }

  function onLimitChange(categoria: string, raw: string) {
    if (raw !== '' && !/^\d*([.,]\d{0,2})?$/.test(raw)) return
    setLimitDrafts((current) => ({ ...current, [categoria]: raw }))
    if (raw === '' || raw === '.' || raw === ',') {
      setLimit(categoria, 0)
      return
    }
    const parsed = parseMonto(raw)
    if (parsed == null) return
    setLimit(categoria, roundMoney(parsed))
  }

  function clearLimitDraft(categoria: string) {
    setLimitDrafts((current) => {
      if (!(categoria in current)) return current
      const next = { ...current }
      delete next[categoria]
      return next
    })
  }

  async function onImport(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    try {
      const parsed = readFinanceFile(await file.arrayBuffer(), file.name)
      const outcome = applyImport(data, parsed.movements, parsed.budgets)
      setData(outcome.data)
      if (outcome.added > 0) {
        const newest = outcome.data.movements.reduce((best, item) => (item.fecha > best ? item.fecha : best), '')
        if (newest) setMonth(newest.slice(0, 7))
      }
      notify(importMessage(outcome))
    } catch {
      notify('No pude leer ese archivo. Usa un CSV o un Excel (.xlsx).')
    }
  }

  function closeMenu(target: EventTarget | null) {
    if (target instanceof HTMLElement) {
      const menu = target.closest('details')
      if (menu) menu.open = false
    }
  }

  function exportCsv(target: EventTarget | null) {
    closeMenu(target)
    downloadFile('movimientos.csv', new Blob([toCsv(data.movements)], { type: 'text/csv;charset=utf-8' }))
  }

  function exportExcel(target: EventTarget | null) {
    closeMenu(target)
    const bytes = buildWorkbook(data)
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
    downloadFile(
      'mis-finanzas.xlsx',
      new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    )
  }

  const dialogCategories = draft ? categoriesFor(draft.tipo, data) : []

  return (
    <div className="app">
      <header className="top">
        <h1>Mis Finanzas</h1>
        <MonthSwitcher month={month} today={today} movements={data.movements} onChange={setMonth} />
        <div className="actions">
          <button
            type="button"
            className="button ghost"
            aria-pressed={theme === 'dark'}
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            onClick={toggleTheme}
          >
            {theme === 'dark' ? 'Claro' : 'Oscuro'}
          </button>
          <label className="button ghost">
            Importar
            <input
              className="sr-only"
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={onImport}
            />
          </label>
          <details className="export">
            <summary className="button ghost">Exportar</summary>
            <div className="export-menu">
              <p className="export-note">Todo lo que llevas anotado</p>
              <button type="button" onClick={(event) => exportCsv(event.currentTarget)}>
                CSV
                <small>movimientos.csv</small>
              </button>
              <button type="button" onClick={(event) => exportExcel(event.currentTarget)}>
                Excel
                <small>mis-finanzas.xlsx</small>
              </button>
            </div>
          </details>
          <button type="button" className="button primary" onClick={openCreate}>
            + Movimiento
          </button>
        </div>
      </header>

      <section className="kpis" aria-label="Saldo del mes">
        <article className="hero">
          <h2>Saldo</h2>
          <strong key={`${month}-saldo-${summary.saldo}`} className="figure">
            {formatMoney(summary.saldo)}
          </strong>
          <p>{monthLabel(month)}</p>
        </article>
      </section>

      <nav className="tabs" role="tablist" aria-label="Secciones">
        {PANELS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`tab-${item.id}`}
            className="tab"
            aria-selected={panel === item.id}
            aria-controls={`panel-${item.id}`}
            onClick={() => setPanel(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <div className="panel" key={panel} id={`panel-${panel}`} role="tabpanel" aria-labelledby={`tab-${panel}`}>
      {panel === 'resumen' ? (
      <>
        <div className="stat-group">
          <article className="kpi">
            <h2>Ingresos</h2>
            <strong key={`${month}-in-${summary.ingresos}`} className="figure">
              {formatMoney(summary.ingresos)}
            </strong>
            <p>Del mes</p>
          </article>
          <article className="kpi">
            <h2>Gastos</h2>
            <strong key={`${month}-out-${summary.gastos}`} className="figure">
              {formatMoney(summary.gastos)}
            </strong>
            <p>Del mes</p>
          </article>
          <article className="kpi">
            <h2>Hoy</h2>
            <strong key={`hoy-${summary.hoy}`} className="figure">
              {formatMoney(summary.hoy)}
            </strong>
            <p>Gastos de hoy</p>
          </article>
        </div>
        <section className="card chart" aria-labelledby="chart-title">
          <div className="card-head">
            <h2 id="chart-title">Gastos por categoría</h2>
          </div>
          {summary.byCategory.length === 0 ? (
            <p className="empty">Todavía no hay gastos en este mes.</p>
          ) : (
            <ul className="bars">
              {summary.byCategory.map((row) => (
                <li key={`${month}-${row.categoria}-${row.monto}`}>
                  <div className="bar-label">
                    <span>{row.categoria}</span>
                    <span>{formatMoney(row.monto)}</span>
                  </div>
                  <div className="track">
                    <div
                      className="fill"
                      style={{ width: `${maxCategory > 0 ? (row.monto / maxCategory) * 100 : 0}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </>
      ) : null}

      {panel === 'presupuesto' ? (
        <section className="card budgets" aria-labelledby="budget-title">
          <div className="card-head">
            <h2 id="budget-title">Presupuesto</h2>
            <p>Uso del mes contra tu límite mensual.</p>
          </div>
          <ul className="budget-list">
            {budgetCategories(data).map((categoria) => {
              const limite = data.budgets.find((budget) => budget.categoria === categoria)?.limite ?? 0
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
                    <p className={`budget-note ${status}`}>{note}</p>
                    <label className="budget-edit">
                      <span>Límite</span>
                      <span className="money-input">
                        <span aria-hidden="true">$</span>
                        <input
                          aria-label={`Límite de ${categoria}`}
                          inputMode="decimal"
                          placeholder="Sin límite"
                          value={limitValue(categoria, limite)}
                          onChange={(event) => onLimitChange(categoria, event.target.value)}
                          onBlur={() => clearLimitDraft(categoria)}
                        />
                      </span>
                    </label>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      {panel === 'movimientos' ? (
        <section className="card movements" aria-labelledby="moves-title">
          <div className="card-head">
            <h2 id="moves-title">Movimientos</h2>
            <p>{monthMovements.length === 1 ? '1 este mes' : `${monthMovements.length} este mes`}</p>
          </div>
          <div className="filters">
            <label>
              Tipo
              <select
                value={tipoFilter}
                onChange={(event) => {
                  if (isTipoFilter(event.target.value)) setTipoFilter(event.target.value)
                }}
              >
                <option value="todos">Todos</option>
                <option value="gasto">Gastos</option>
                <option value="ingreso">Ingresos</option>
              </select>
            </label>
            <label>
              Categoría
              <select value={categoryActive} onChange={(event) => setCategory(event.target.value)}>
                <option value="todas">Todas</option>
                {options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {visible.length === 0 ? (
            <div className="empty-block">
              <p>{monthMovements.length === 0 ? 'Nada anotado en este mes.' : 'Nada coincide con el filtro.'}</p>
              {monthMovements.length === 0 ? (
                <button type="button" className="button primary" onClick={openCreate}>
                  Anotar un movimiento
                </button>
              ) : null}
            </div>
          ) : (
            <ul className="moves">
              {visible.map((movement) => (
                <li key={movement.id} className={pendingDelete === movement.id ? 'pending' : undefined}>
                  <time dateTime={movement.fecha}>{formatDay(movement.fecha, today)}</time>
                  <span className="pill">{movement.categoria}</span>
                  <span className="note">{movement.nota || 'Sin nota'}</span>
                  <span className={movement.tipo === 'gasto' ? 'amt neg' : 'amt pos'}>
                    {movement.tipo === 'gasto' ? '−' : '+'}
                    {formatMoney(movement.monto)}
                  </span>
                  <span className="row-actions">
                    {pendingDelete === movement.id ? (
                      <>
                        <button type="button" className="danger" onClick={() => remove(movement.id)}>
                          ¿Borrar?
                        </button>
                        <button type="button" onClick={() => setPendingDelete(null)}>
                          Cancelar
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" onClick={() => openEdit(movement)}>
                          Editar
                        </button>
                        <button type="button" onClick={() => setPendingDelete(movement.id)}>
                          Borrar
                        </button>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {panel === 'graficos' ? (
        <div className="charts">
          <section className="card" aria-labelledby="daily-title">
            <div className="card-head">
              <h2 id="daily-title">Gasto por día</h2>
              <p>Cómo se repartió el mes.</p>
            </div>
            <DailyChart days={days} />
          </section>
          <section className="card" aria-labelledby="hist-title">
            <div className="card-head">
              <h2 id="hist-title">Tamaño de cada gasto</h2>
              <p>Cuántos gastos caen en cada rango.</p>
            </div>
            <AmountHistogram bins={bins} />
          </section>
        </div>
      ) : null}
      </div>

      {draft ? (
        <MovementDialog
          draft={draft}
          categories={dialogCategories}
          error={formError}
          onChange={updateDraft}
          onClose={closeDialog}
          onSubmit={saveDraft}
        />
      ) : null}
      {notice ? (
        <div className="toast" role="status" onClick={() => setNotice(null)}>
          {notice.text}
        </div>
      ) : null}
    </div>
  )
}
