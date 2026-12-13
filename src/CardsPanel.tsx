import { useState } from 'react'
import { Confirm } from './Confirm'
import { Sheet } from './Sheet'
import { cardPayments, removeCard, summarizeCard } from './cards'
import { formatDay, formatMoney, parseFecha, parseMonto, roundMoney, sameName, type Card, type FinanceData } from './domain'

interface CardDraft {
  id: string | null
  nombre: string
  limite: string
  corte: string
  pago: string
}

interface PaymentDraft {
  tarjetaId: string
  monto: string
  fecha: string
}

interface CardsPanelProps {
  data: FinanceData
  today: string
  onChange: (data: FinanceData) => void
  notify: (text: string) => void
}

function dayField(raw: string): boolean {
  return raw === '' || /^\d{1,2}$/.test(raw)
}

function dueText(days: number, fecha: string, today: string): string {
  if (days < 0) return `venció ${formatDay(fecha, today).toLowerCase()}`
  if (days === 0) return 'vence hoy'
  if (days === 1) return 'vence mañana'
  return `en ${days} días`
}

export function CardsPanel({ data, today, onChange, notify }: CardsPanelProps) {
  const [card, setCard] = useState<CardDraft | null>(null)
  const [payment, setPayment] = useState<PaymentDraft | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pendingCard, setPendingCard] = useState<string | null>(null)
  const [pendingPayment, setPendingPayment] = useState<string | null>(null)

  function patchCard(next: CardDraft) {
    setCard(next)
    setError(null)
  }

  function patchPayment(next: PaymentDraft) {
    setPayment(next)
    setError(null)
  }

  function openCard(existing?: Card) {
    setError(null)
    setPendingCard(null)
    setCard(
      existing
        ? {
            id: existing.id,
            nombre: existing.nombre,
            limite: existing.limite > 0 ? String(existing.limite) : '',
            corte: String(existing.corte),
            pago: String(existing.pago),
          }
        : { id: null, nombre: '', limite: '', corte: '', pago: '' },
    )
  }

  function saveCard() {
    if (!card) return
    const nombre = card.nombre.trim()
    if (!nombre) return setError('Ponle un nombre a la tarjeta.')
    if (data.cards.some((item) => item.id !== card.id && sameName(item.nombre, nombre))) {
      return setError('Ya tienes una tarjeta con ese nombre.')
    }
    const limite = card.limite.trim() === '' ? 0 : parseMonto(card.limite)
    if (limite == null) return setError('El límite no es un monto válido.')
    const corte = Number(card.corte)
    const pago = Number(card.pago)
    if (!Number.isInteger(corte) || corte < 1 || corte > 31) return setError('El día de corte va de 1 a 31.')
    if (!Number.isInteger(pago) || pago < 1 || pago > 31) return setError('El día de pago va de 1 a 31.')
    const saved: Card = { id: card.id ?? crypto.randomUUID(), nombre, limite: roundMoney(limite), corte, pago }
    onChange({
      ...data,
      cards: card.id ? data.cards.map((item) => (item.id === saved.id ? saved : item)) : [...data.cards, saved],
    })
    setCard(null)
    setError(null)
    notify(card.id ? 'Tarjeta actualizada.' : 'Tarjeta agregada.')
  }

  function openPayment(tarjetaId: string) {
    setError(null)
    setPayment({ tarjetaId, monto: '', fecha: today })
  }

  function savePayment() {
    if (!payment) return
    const monto = parseMonto(payment.monto)
    if (monto == null || monto <= 0) return setError('Escribe un monto mayor que cero.')
    const fecha = parseFecha(payment.fecha)
    if (!fecha) return setError('Elige una fecha válida.')
    onChange({
      ...data,
      payments: [
        ...data.payments,
        { id: crypto.randomUUID(), tarjetaId: payment.tarjetaId, fecha, monto: roundMoney(monto) },
      ],
    })
    setPayment(null)
    setError(null)
    notify('Pago registrado. Tu deuda de la tarjeta bajó; el gasto del mes no cambia.')
  }

  function dropCard(id: string) {
    const result = removeCard(data, id)
    setPendingCard(null)
    if (result.error) return notify(result.error)
    onChange(result.data)
  }

  function dropPayment(id: string) {
    onChange({ ...data, payments: data.payments.filter((item) => item.id !== id) })
    setPendingPayment(null)
  }

  const cardToDrop = pendingCard ? data.cards.find((item) => item.id === pendingCard) : undefined
  const paymentToDrop = pendingPayment ? data.payments.find((item) => item.id === pendingPayment) : undefined
  const paymentCard = payment ? data.cards.find((item) => item.id === payment.tarjetaId) : undefined
  const paymentSummary = paymentCard ? summarizeCard(data, paymentCard, today) : null

  return (
    <section className="card" aria-labelledby="cards-title">
      <div className="card-head head-row">
        <div>
          <h2 id="cards-title">Tarjetas de crédito</h2>
          <p>Lo que compras con tarjeta cuenta como gasto el día de la compra. Pagar la tarjeta solo baja tu deuda.</p>
        </div>
        <button type="button" className="button primary" onClick={() => openCard()}>
          + Tarjeta
        </button>
      </div>

      {data.cards.length === 0 ? (
        <div className="empty-block">
          <p>Agrega tu tarjeta con su día de corte y de pago. Después elige “Tarjeta de crédito” al anotar un gasto.</p>
        </div>
      ) : (
        <div className="card-stack">
          {data.cards.map((item) => {
            const summary = summarizeCard(data, item, today)
            const payments = cardPayments(data, item.id).slice(0, 3)
            return (
              <article className="credit" key={item.id} aria-label={`Tarjeta ${item.nombre}`}>
                <header className="credit-head">
                  <h3>{item.nombre}</h3>
                  <span className="row-actions">
                    <button type="button" onClick={() => openCard(item)}>
                      Editar
                    </button>
                    <button type="button" onClick={() => setPendingCard(item.id)}>
                      Quitar
                    </button>
                  </span>
                </header>

                <p className="credit-owed">
                  <span className="figure">{formatMoney(Math.max(0, summary.deuda))}</span>
                  <span className="credit-label">{summary.deuda < 0 ? 'a tu favor' : 'de deuda'}</span>
                </p>
                {item.limite > 0 ? (
                  <div
                    className="track"
                    role="meter"
                    aria-label={`Uso de ${item.nombre}`}
                    aria-valuemin={0}
                    aria-valuemax={item.limite}
                    aria-valuenow={Math.min(item.limite, Math.max(0, summary.deuda))}
                    aria-valuetext={`${formatMoney(Math.max(0, summary.deuda))} de ${formatMoney(item.limite)}`}
                  >
                    <div
                      className={`fill ${summary.uso >= 1 ? 'over' : summary.uso >= 0.8 ? 'warn' : 'ok'}`}
                      style={{ width: `${Math.min(100, Math.max(0, summary.uso) * 100)}%` }}
                    />
                  </div>
                ) : null}

                <dl className="facts">
                  <div>
                    <dt>Disponible</dt>
                    <dd>{summary.disponible == null ? 'Sin límite' : formatMoney(summary.disponible)}</dd>
                  </div>
                  <div>
                    <dt>Estado de cuenta</dt>
                    <dd>{formatMoney(summary.estado)}</dd>
                    <small>
                      Paga antes del {formatDay(summary.pagoLimite, today)} ({dueText(summary.diasParaPago, summary.pagoLimite, today)})
                    </small>
                  </div>
                  <div>
                    <dt>Este ciclo</dt>
                    <dd>{formatMoney(summary.cicloActual)}</dd>
                    <small>
                      Corte el {formatDay(summary.proximoCorte, today)} ({dueText(summary.diasParaCorte, summary.proximoCorte, today)})
                    </small>
                  </div>
                </dl>

                <div className="credit-foot">
                  <button type="button" className="button primary" onClick={() => openPayment(item.id)}>
                    Registrar pago
                  </button>
                </div>

                {payments.length > 0 ? (
                  <ul className="rows compact" aria-label={`Últimos pagos de ${item.nombre}`}>
                    {payments.map((row) => (
                      <li key={row.id}>
                        <div className="row-main">
                          <span>Pago · {formatDay(row.fecha, today)}</span>
                        </div>
                        <span className="amt">{formatMoney(row.monto)}</span>
                        <span className="row-actions">
                          <button type="button" onClick={() => setPendingPayment(row.id)}>
                            Borrar
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            )
          })}
        </div>
      )}

      {card ? (
        <Sheet
          title={card.id ? 'Editar tarjeta' : 'Nueva tarjeta'}
          titleId="card-title"
          error={error}
          onClose={() => {
            setCard(null)
            setError(null)
          }}
          onSubmit={saveCard}
        >
          <label className="field">
            Nombre
            <input
              autoFocus
              value={card.nombre}
              placeholder="BBVA Azul, Nu…"
              onChange={(event) => patchCard({ ...card, nombre: event.target.value })}
            />
          </label>
          <label className="field">
            Límite de crédito (opcional)
            <input
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={card.limite}
              onChange={(event) => {
                const raw = event.target.value
                if (raw === '' || /^\d*([.,]\d{0,2})?$/.test(raw)) patchCard({ ...card, limite: raw })
              }}
            />
          </label>
          <label className="field">
            Día de corte
            <input
              inputMode="numeric"
              autoComplete="off"
              placeholder="Ej. 28"
              value={card.corte}
              onChange={(event) => dayField(event.target.value) && patchCard({ ...card, corte: event.target.value })}
            />
          </label>
          <label className="field">
            Día límite de pago
            <input
              inputMode="numeric"
              autoComplete="off"
              placeholder="Ej. 18"
              value={card.pago}
              onChange={(event) => dayField(event.target.value) && patchCard({ ...card, pago: event.target.value })}
            />
          </label>
        </Sheet>
      ) : null}

      {payment && paymentCard ? (
        <Sheet
          title={`Pago a ${paymentCard.nombre}`}
          titleId="payment-title"
          submitLabel="Registrar"
          error={error}
          onClose={() => {
            setPayment(null)
            setError(null)
          }}
          onSubmit={savePayment}
        >
          <label className="field">
            Monto
            <input
              autoFocus
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={payment.monto}
              onChange={(event) => {
                const raw = event.target.value
                if (raw === '' || /^\d*([.,]\d{0,2})?$/.test(raw)) patchPayment({ ...payment, monto: raw })
              }}
            />
          </label>
          {paymentSummary && (paymentSummary.estado > 0 || paymentSummary.deuda > 0) ? (
            <div className="quick-fill">
              {paymentSummary.estado > 0 ? (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => patchPayment({ ...payment, monto: String(paymentSummary.estado) })}
                >
                  Usar el estado de cuenta ({formatMoney(paymentSummary.estado)})
                </button>
              ) : null}
              {paymentSummary.deuda > 0 ? (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => patchPayment({ ...payment, monto: String(paymentSummary.deuda) })}
                >
                  Liquidar todo ({formatMoney(paymentSummary.deuda)})
                </button>
              ) : null}
            </div>
          ) : null}
          <label className="field">
            Fecha
            <input type="date" value={payment.fecha} onChange={(event) => patchPayment({ ...payment, fecha: event.target.value })} />
          </label>
        </Sheet>
      ) : null}

      {cardToDrop ? (
        <Confirm
          title="¿Quitar esta tarjeta?"
          message={`Se quitará “${cardToDrop.nombre}” con sus pagos registrados. Si tiene compras o gastos fijos, no se podrá quitar. No se puede deshacer.`}
          confirmLabel="Quitar"
          onConfirm={() => dropCard(cardToDrop.id)}
          onCancel={() => setPendingCard(null)}
        />
      ) : null}

      {paymentToDrop ? (
        <Confirm
          title="¿Borrar este pago?"
          message={`Se borrará el pago de ${formatMoney(paymentToDrop.monto)} del ${formatDay(paymentToDrop.fecha, today)} y la deuda de la tarjeta volverá a subir. No se puede deshacer.`}
          onConfirm={() => dropPayment(paymentToDrop.id)}
          onCancel={() => setPendingPayment(null)}
        />
      ) : null}
    </section>
  )
}
