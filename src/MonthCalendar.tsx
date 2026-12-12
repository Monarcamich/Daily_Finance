import { useEffect, useId, useRef, useState } from 'react'
import { monthLabel, shiftMonth, type Movement } from './domain'

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

function monthsWithActivity(movements: Movement[]): Set<string> {
  return new Set(movements.map((movement) => movement.fecha.slice(0, 7)))
}

function expenseDays(movements: Movement[], key: string): Set<number> {
  const days = new Set<number>()
  for (const movement of movements) {
    if (movement.tipo === 'gasto' && movement.fecha.startsWith(key)) {
      days.add(Number(movement.fecha.slice(8, 10)))
    }
  }
  return days
}

function mondayOffset(year: number, monthIndex: number): number {
  const weekday = new Date(year, monthIndex, 1).getDay()
  return (weekday + 6) % 7
}

export function MonthSwitcher({
  month,
  today,
  movements,
  onChange,
}: {
  month: string
  today: string
  movements: Movement[]
  onChange: (month: string) => void
}) {
  const currentMonth = today.slice(0, 7)
  const todayDay = Number(today.slice(8, 10))
  const [open, setOpen] = useState(false)
  const [preview, setPreview] = useState(month)
  const rootRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const activeMonths = monthsWithActivity(movements)

  useEffect(() => {
    setPreview(month)
  }, [month])

  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    function onPointer(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onPointer)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onPointer)
    }
  }, [open])

  const previewYear = Number(preview.slice(0, 4))
  const previewMonth = Number(preview.slice(5, 7)) - 1
  const daysInPreview = new Date(previewYear, previewMonth + 1, 0).getDate()
  const offset = mondayOffset(previewYear, previewMonth)
  const spentDays = expenseDays(movements, preview)

  function shiftYear(delta: number) {
    const nextYear = previewYear + delta
    setPreview(`${nextYear}-${preview.slice(5, 7)}`)
  }

  function chooseDay() {
    onChange(preview)
    setOpen(false)
  }

  return (
    <div className="month-switch" ref={rootRef}>
      <div className="month-nav">
        <button type="button" className="icon-button" aria-label="Mes anterior" onClick={() => onChange(shiftMonth(month, -1))}>
          ‹
        </button>
        <button
          type="button"
          className="month-label"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen((value) => !value)}
        >
          {monthLabel(month)}
        </button>
        <button type="button" className="icon-button" aria-label="Mes siguiente" onClick={() => onChange(shiftMonth(month, 1))}>
          ›
        </button>
      </div>
      {month !== currentMonth ? (
        <button type="button" className="text-button" onClick={() => onChange(currentMonth)}>
          Ir a este mes
        </button>
      ) : null}
      {open ? (
        <div className="calendar" role="dialog" aria-labelledby={titleId}>
          <div className="calendar-year">
            <button type="button" className="icon-button" aria-label="Año anterior" onClick={() => shiftYear(-1)}>
              ‹
            </button>
            <strong id={titleId}>{previewYear}</strong>
            <button type="button" className="icon-button" aria-label="Año siguiente" onClick={() => shiftYear(1)}>
              ›
            </button>
          </div>
          <div className="calendar-months" role="listbox" aria-label="Meses">
            {MONTHS.map((name, index) => {
              const key = `${previewYear}-${String(index + 1).padStart(2, '0')}`
              const selected = key === preview
              return (
                <button
                  key={key}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={key === month ? 'is-open' : undefined}
                  onClick={() => setPreview(key)}
                >
                  {name}
                  {activeMonths.has(key) ? <i className="calendar-dot" aria-hidden="true" /> : <i className="calendar-dot spacer" aria-hidden="true" />}
                </button>
              )
            })}
          </div>
          <p className="calendar-caption">{monthLabel(preview)}</p>
          <div className="calendar-week" aria-hidden="true">
            {WEEKDAYS.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className="calendar-days" role="grid" aria-label={`Días de ${monthLabel(preview)}`}>
            {Array.from({ length: offset }, (_, index) => (
              <span key={`empty-${index}`} />
            ))}
            {Array.from({ length: daysInPreview }, (_, index) => {
              const day = index + 1
              const isToday = preview === currentMonth && day === todayDay
              return (
                <button key={day} type="button" className={isToday ? 'is-today' : undefined} onClick={chooseDay}>
                  {day}
                  {spentDays.has(day) ? <i className="calendar-dot" aria-hidden="true" /> : <i className="calendar-dot spacer" aria-hidden="true" />}
                </button>
              )
            })}
          </div>
          <button
            type="button"
            className="text-button calendar-today"
            onClick={() => {
              onChange(currentMonth)
              setOpen(false)
            }}
          >
            Hoy
          </button>
        </div>
      ) : null}
    </div>
  )
}
