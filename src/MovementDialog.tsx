import { useEffect, useRef } from 'react'
import { MethodFields } from './MethodFields'
import type { Card, Metodo, MovementType } from './domain'

export interface Draft {
  id: string | null
  tipo: MovementType
  monto: string
  categoria: string
  fecha: string
  nota: string
  metodo: Metodo
  tarjetaId: string
}

interface MovementDialogProps {
  draft: Draft
  categories: string[]
  cards: Card[]
  error: string | null
  onChange: (draft: Draft) => void
  onClose: () => void
  onSubmit: () => void
}

export function MovementDialog({ draft, categories, cards, error, onChange, onClose, onSubmit }: MovementDialogProps) {
  const montoRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    montoRef.current?.focus()
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function setTipo(tipo: MovementType) {
    onChange({ ...draft, tipo })
  }

  function onMonto(raw: string) {
    if (raw === '' || /^\d*([.,]\d{0,2})?$/.test(raw)) {
      onChange({ ...draft, monto: raw })
    }
  }

  return (
    <div
      className="backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="movement-title"
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit()
        }}
      >
        <h2 id="movement-title">{draft.id ? 'Editar movimiento' : 'Nuevo movimiento'}</h2>
        <div className="segmented" role="group" aria-label="Tipo de movimiento">
          <button type="button" data-tipo="gasto" aria-pressed={draft.tipo === 'gasto'} onClick={() => setTipo('gasto')}>
            Gasto
          </button>
          <button type="button" data-tipo="ingreso" aria-pressed={draft.tipo === 'ingreso'} onClick={() => setTipo('ingreso')}>
            Ingreso
          </button>
        </div>
        <label className="field">
          Monto
          <input
            ref={montoRef}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={draft.monto}
            onChange={(event) => onMonto(event.target.value)}
          />
        </label>
        <label className="field">
          Categoría
          <select value={draft.categoria} onChange={(event) => onChange({ ...draft, categoria: event.target.value })}>
            {categories.map((categoria) => (
              <option key={categoria} value={categoria}>
                {categoria}
              </option>
            ))}
          </select>
        </label>
        <MethodFields
          metodo={draft.metodo}
          tarjetaId={draft.tarjetaId}
          cards={cards}
          allowCredit={draft.tipo === 'gasto'}
          onChange={(metodo, tarjetaId) => onChange({ ...draft, metodo, tarjetaId })}
        />
        <label className="field">
          Fecha
          <input type="date" value={draft.fecha} onChange={(event) => onChange({ ...draft, fecha: event.target.value })} />
        </label>
        <label className="field">
          Nota
          <input
            value={draft.nota}
            placeholder="Opcional"
            onChange={(event) => onChange({ ...draft, nota: event.target.value })}
          />
        </label>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="dialog-actions">
          <button type="button" className="button ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="button primary">
            Guardar
          </button>
        </div>
      </form>
    </div>
  )
}
