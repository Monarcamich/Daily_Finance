import { useCallback, useEffect, useState } from 'react'
import type { ChangeEvent } from 'react'
import { BudgetPanel } from './BudgetPanel'
import { AmountHistogram, DailyChart } from './Charts'
import { CardsPanel } from './CardsPanel'
import { ComparePanel } from './ComparePanel'
import { Confirm } from './Confirm'
import { MovementDialog, type Draft } from './MovementDialog'
import { MonthSwitcher } from './MonthCalendar'
import { RecurringPanel } from './RecurringPanel'
import { defaultCompare } from './compare'
import {
  METODOS,
  applyImport,
  cardName,
  categoriesFor,
  dailySpending,
  expenseHistogram,
  filterOptions,
  formatDay,
  formatMoney,
  importMessage,
  metodoLabel,
  metodoOf,
  monthLabel,
  movementsInMonth,
  parseFecha,
  parseMonto,
  roundMoney,
  spentByCategory,
  spentByMetodo,
  summarize,
  todayISO,
  toCsv,
  type Metodo,
  type Movement,
  type MovementType,
  type FinanceData,
} from './domain'
import { downloadFile } from './download'
import { applyRecurring } from './recurring'
import { loadData, parseData, saveData } from './storage'
import { extractBackup, toBackupJson } from './sync'
import { SYNC_LABEL, useCloudSync } from './useCloudSync'
import { applyTheme, readTheme, storeTheme, systemTheme, THEME_KEY, type Theme } from './theme'
import { buildWorkbook, readFinanceFile } from './workbook'

interface Notice {
  id: number
  text: string
}

type Panel = 'resumen' | 'movimientos' | 'presupuesto' | 'fijos' | 'tarjetas' | 'graficos'

const PANELS: { id: Panel; label: string }[] = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'movimientos', label: 'Movimientos' },
  { id: 'presupuesto', label: 'Presupuesto' },
  { id: 'fijos', label: 'Fijos' },
  { id: 'tarjetas', label: 'Tarjetas' },
  { id: 'graficos', label: 'Gráficos' },
]

function isTipoFilter(value: string): value is 'todos' | MovementType {
  return value === 'todos' || value === 'gasto' || value === 'ingreso'
}

function isMetodoFilter(value: string): value is 'todos' | Metodo {
  return value === 'todos' || METODOS.some((item) => item.id === value)
}

function fixedMessage(count: number): string {
  return count === 1 ? 'Se anotó 1 gasto fijo.' : `Se anotaron ${count} gastos fijos.`
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
    </svg>
  )
}

export function App() {
  const today = todayISO()
  const currentMonth = today.slice(0, 7)
  const [boot] = useState(() => applyRecurring(loadData(), todayISO()))
  const [data, setData] = useState(boot.data)
  const [month, setMonth] = useState(currentMonth)
  const [panel, setPanel] = useState<Panel>('resumen')
  const [tipoFilter, setTipoFilter] = useState<'todos' | MovementType>('todos')
  const [metodoFilter, setMetodoFilter] = useState<'todos' | Metodo>('todos')
  const [category, setCategory] = useState('todas')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)
  const [restoreCandidate, setRestoreCandidate] = useState<FinanceData | null>(null)
  const [notice, setNotice] = useState<Notice | null>(() =>
    boot.created > 0 ? { id: Date.now(), text: fixedMessage(boot.created) } : null,
  )
  const [compareMonths, setCompareMonths] = useState(() => defaultCompare(currentMonth))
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
  }, [month, tipoFilter, metodoFilter, category])

  const notify = useCallback((text: string) => {
    setNotice({ id: Date.now(), text })
  }, [])

  const cloud = useCloudSync({ data, setData, notify })

  const closeDialog = useCallback(() => {
    setDraft(null)
    setFormError(null)
  }, [])

  const pendingMovement = pendingDelete ? data.movements.find((item) => item.id === pendingDelete) : undefined
  const monthMovements = movementsInMonth(data, month)
  const summary = summarize(data, month, today)
  const spent = spentByCategory(data, month)
  const byMetodo = spentByMetodo(data, month)
  const options = filterOptions(monthMovements, tipoFilter)
  const categoryActive = options.some((option) => option.value === category) ? category : 'todas'
  const visible = monthMovements.filter((movement) => {
    if (tipoFilter !== 'todos' && movement.tipo !== tipoFilter) return false
    if (metodoFilter !== 'todos' && metodoOf(movement) !== metodoFilter) return false
    if (categoryActive === 'todas') return true
    return `${movement.tipo}:${movement.categoria}` === categoryActive
  })
  const maxCategory = summary.byCategory[0]?.monto ?? 0
  const maxMetodo = byMetodo[0]?.monto ?? 0
  const days = dailySpending(data, month)
  const bins = expenseHistogram(monthMovements)

  function methodTag(movement: Movement): string | null {
    const metodo = metodoOf(movement)
    if (metodo === 'efectivo') return null
    if (metodo === 'tarjeta') return cardName(data.cards, movement.tarjetaId) || metodoLabel(metodo)
    return metodoLabel(metodo)
  }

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
      metodo: 'efectivo',
      tarjetaId: '',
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
      metodo: metodoOf(movement),
      tarjetaId: movement.tarjetaId ?? '',
    })
  }

  function updateDraft(next: Draft) {
    if (!draft) return
    let resolved = next
    if (next.tipo !== draft.tipo) {
      const choices = categoriesFor(next.tipo, data)
      if (!choices.includes(next.categoria)) resolved = { ...resolved, categoria: choices[0] ?? next.categoria }
      if (next.tipo === 'ingreso' && resolved.metodo === 'tarjeta') {
        resolved = { ...resolved, metodo: 'efectivo', tarjetaId: '' }
      }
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
    if (draft.metodo === 'tarjeta' && !data.cards.some((card) => card.id === draft.tarjetaId)) {
      setFormError('Elige la tarjeta.')
      return
    }
    const existing = draft.id ? data.movements.find((item) => item.id === draft.id) : undefined
    const movement: Movement = {
      id: draft.id ?? crypto.randomUUID(),
      fecha,
      tipo: draft.tipo,
      categoria,
      monto: roundMoney(monto),
      nota: draft.nota.trim(),
      metodo: draft.metodo,
      ...(draft.metodo === 'tarjeta' ? { tarjetaId: draft.tarjetaId } : {}),
      ...(existing?.reglaId ? { reglaId: existing.reglaId } : {}),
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

  async function onImport(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    try {
      const parsed = readFinanceFile(await file.arrayBuffer(), file.name)
      const outcome = applyImport(data, parsed.movements, parsed.budgets, undefined, parsed.extras, today)
      const recurring = applyRecurring(outcome.data, today)
      setData(recurring.data)
      if (outcome.added > 0) {
        const newest = outcome.data.movements.reduce((best, item) => (item.fecha > best ? item.fecha : best), '')
        if (newest) setMonth(newest.slice(0, 7))
      }
      const extra = recurring.created > 0 ? ` ${fixedMessage(recurring.created)}` : ''
      notify(`${importMessage(outcome)}${extra}`)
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
    downloadFile('movimientos.csv', new Blob([toCsv(data.movements, data.cards)], { type: 'text/csv;charset=utf-8' }))
  }

  function exportBackup(target: EventTarget | null) {
    closeMenu(target)
    const stamp = today
    downloadFile(`mis-finanzas-copia-${stamp}.json`, new Blob([toBackupJson(data)], { type: 'application/json' }))
  }

  async function onRestoreFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    const menu = input.closest('details')
    input.value = ''
    if (menu) menu.open = false
    if (!file) return
    const restored = parseData(extractBackup(await file.text()))
    if (!restored) {
      notify('No pude leer esa copia. Usa un archivo .json guardado desde esta app.')
      return
    }
    setRestoreCandidate(restored)
  }

  function confirmRestore() {
    if (!restoreCandidate) return
    setData(restoreCandidate)
    setRestoreCandidate(null)
    notify('Copia restaurada.')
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
          <div className="account" aria-label="Cuenta y sincronización">
            {!cloud.user ? (
              cloud.ready ? (
                <button type="button" className="button ghost" onClick={() => void cloud.signIn()}>
                  Entrar con Google
                </button>
              ) : null
            ) : (
              <>
                <span className="account-mail" title={cloud.user.email}>
                  {cloud.user.email}
                </span>
                <span className={`sync-state ${cloud.status}`} role="status">
                  {SYNC_LABEL[cloud.status]}
                </span>
                <button type="button" className="button ghost" onClick={() => void cloud.signOut()}>
                  Cerrar sesión
                </button>
              </>
            )}
          </div>
          <button
            type="button"
            className="icon-toggle"
            aria-pressed={theme === 'dark'}
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
            onClick={toggleTheme}
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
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
                <small>Solo movimientos</small>
              </button>
              <button type="button" onClick={(event) => exportExcel(event.currentTarget)}>
                Excel
                <small>Movimientos, presupuestos, fijos y tarjetas</small>
              </button>
              <p className="export-note">Copia de seguridad</p>
              <button type="button" onClick={(event) => exportBackup(event.currentTarget)}>
                Guardar copia
                <small>Todo en un archivo .json</small>
              </button>
              <label className="menu-file">
                Restaurar copia
                <small>Reemplaza lo que tienes por un archivo .json</small>
                <input className="sr-only" type="file" accept=".json,application/json" onChange={onRestoreFile} />
              </label>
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
        {byMetodo.length > 0 ? (
          <section className="card chart" aria-labelledby="method-title">
            <div className="card-head">
              <h2 id="method-title">Gastos por método de pago</h2>
            </div>
            <ul className="bars">
              {byMetodo.map((row) => (
                <li key={`${month}-${row.metodo}-${row.monto}`}>
                  <div className="bar-label">
                    <span>{metodoLabel(row.metodo)}</span>
                    <span>{formatMoney(row.monto)}</span>
                  </div>
                  <div className="track">
                    <div
                      className="fill"
                      style={{ width: `${maxMetodo > 0 ? (row.monto / maxMetodo) * 100 : 0}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </>
      ) : null}

      {panel === 'presupuesto' ? (
        <BudgetPanel data={data} month={month} spent={spent} onChange={setData} />
      ) : null}

      {panel === 'fijos' ? (
        <RecurringPanel data={data} today={today} onChange={setData} notify={notify} />
      ) : null}

      {panel === 'tarjetas' ? (
        <CardsPanel data={data} today={today} onChange={setData} notify={notify} />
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
            <label>
              Método
              <select
                value={metodoFilter}
                onChange={(event) => {
                  if (isMetodoFilter(event.target.value)) setMetodoFilter(event.target.value)
                }}
              >
                <option value="todos">Todos</option>
                {METODOS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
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
              {visible.map((movement) => {
                const tag = methodTag(movement)
                return (
                  <li key={movement.id} className={pendingDelete === movement.id ? 'pending' : undefined}>
                    <time dateTime={movement.fecha}>{formatDay(movement.fecha, today)}</time>
                    <span className="pill">{movement.categoria}</span>
                    <span className="note">
                      <span className="note-text">{movement.nota || 'Sin nota'}</span>
                      {tag ? <span className="tag">{tag}</span> : null}
                      {movement.reglaId ? <span className="tag">Fijo</span> : null}
                    </span>
                    <span className={movement.tipo === 'gasto' ? 'amt neg' : 'amt pos'}>
                      {movement.tipo === 'gasto' ? '−' : '+'}
                      {formatMoney(movement.monto)}
                    </span>
                    <span className="row-actions">
                      <button type="button" onClick={() => openEdit(movement)}>
                        Editar
                      </button>
                      <button type="button" onClick={() => setPendingDelete(movement.id)}>
                        Borrar
                      </button>
                    </span>
                  </li>
                )
              })}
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
          <ComparePanel data={data} today={today} months={compareMonths} onChange={setCompareMonths} />
        </div>
      ) : null}
      </div>

      {draft ? (
        <MovementDialog
          draft={draft}
          categories={dialogCategories}
          cards={data.cards}
          error={formError}
          onChange={updateDraft}
          onClose={closeDialog}
          onSubmit={saveDraft}
        />
      ) : null}
      {restoreCandidate ? (
        <Confirm
          title="¿Restaurar esta copia?"
          message={`Reemplazará todo lo que tienes ahora por la copia: ${restoreCandidate.movements.length} movimientos, ${restoreCandidate.cards.length} tarjetas y ${restoreCandidate.recurrings.length} gastos fijos.${cloud.user ? ' Como tienes sesión, también se actualizará en la nube.' : ''} No se puede deshacer.`}
          confirmLabel="Restaurar"
          onConfirm={confirmRestore}
          onCancel={() => setRestoreCandidate(null)}
        />
      ) : null}
      {pendingMovement ? (
        <Confirm
          title="¿Borrar este movimiento?"
          message={`Se borrará ${pendingMovement.nota ? `“${pendingMovement.nota}”` : pendingMovement.categoria} por ${formatMoney(pendingMovement.monto)} (${formatDay(pendingMovement.fecha, today)}). No se puede deshacer.`}
          onConfirm={() => remove(pendingMovement.id)}
          onCancel={() => setPendingDelete(null)}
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
