import { METODOS, parseMetodo, type Card, type Metodo } from './domain'

interface MethodFieldsProps {
  metodo: Metodo
  tarjetaId: string
  cards: Card[]
  allowCredit: boolean
  onChange: (metodo: Metodo, tarjetaId: string) => void
}

export function MethodFields({ metodo, tarjetaId, cards, allowCredit, onChange }: MethodFieldsProps) {
  const noCards = cards.length === 0
  return (
    <>
      <label className="field">
        Método de pago
        <select
          value={metodo}
          onChange={(event) => {
            const next = parseMetodo(event.target.value) ?? 'efectivo'
            onChange(next, next === 'tarjeta' ? tarjetaId || cards[0]?.id || '' : '')
          }}
        >
          {METODOS.filter((item) => allowCredit || item.id !== 'tarjeta').map((item) => (
            <option key={item.id} value={item.id} disabled={item.id === 'tarjeta' && noCards}>
              {item.id === 'tarjeta' && noCards ? 'Tarjeta de crédito (agrega una en Tarjetas)' : item.label}
            </option>
          ))}
        </select>
      </label>
      {metodo === 'tarjeta' ? (
        <label className="field">
          Tarjeta
          <select value={tarjetaId} onChange={(event) => onChange(metodo, event.target.value)}>
            {cards.map((card) => (
              <option key={card.id} value={card.id}>
                {card.nombre}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </>
  )
}
