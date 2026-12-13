import { MAX_COMPARE, availableMonths, compareCategories, monthTotals, percentChange } from './compare'
import { formatMoney, monthLabel, monthShortLabel, type FinanceData } from './domain'

interface ComparePanelProps {
  data: FinanceData
  today: string
  months: string[]
  onChange: (months: string[]) => void
}

function signed(value: number | null): string {
  if (value == null) return '—'
  if (value === 0) return '0%'
  return `${value > 0 ? '+' : '−'}${Math.abs(value)}%`
}

export function ComparePanel({ data, today, months, onChange }: ComparePanelProps) {
  const keys = months.slice().sort()
  const totals = monthTotals(data, keys, today)
  const categories = compareCategories(data, keys)
  const options = availableMonths(data, today).filter((key) => !keys.includes(key))
  const max = Math.max(0, ...totals.flatMap((row) => [row.ingresos, row.gastos]))
  const hasData = max > 0

  function add(key: string) {
    if (!key || keys.includes(key) || keys.length >= MAX_COMPARE) return
    onChange([...keys, key].sort())
  }

  function drop(key: string) {
    onChange(keys.filter((item) => item !== key))
  }

  return (
    <section className="card wide" aria-labelledby="compare-title">
      <div className="card-head">
        <h2 id="compare-title">Comparar meses</h2>
        <p>Elige hasta {MAX_COMPARE} meses y mira cómo cambian tus ingresos y gastos.</p>
      </div>

      <div className="chips" role="group" aria-label="Meses a comparar">
        {keys.map((key) => (
          <span className="chip" key={key}>
            {monthShortLabel(key)}
            <button type="button" aria-label={`Quitar ${monthLabel(key)}`} onClick={() => drop(key)}>
              ×
            </button>
          </span>
        ))}
        {keys.length < MAX_COMPARE && options.length > 0 ? (
          <label className="chip-add">
            <span className="sr-only">Agregar un mes a la comparación</span>
            <select value="" onChange={(event) => add(event.target.value)}>
              <option value="">+ Agregar mes</option>
              {options
                .slice()
                .reverse()
                .map((key) => (
                  <option key={key} value={key}>
                    {monthLabel(key)}
                  </option>
                ))}
            </select>
          </label>
        ) : null}
      </div>

      {keys.length === 0 ? (
        <p className="empty">Agrega al menos un mes para compararlo.</p>
      ) : !hasData ? (
        <p className="empty">Los meses elegidos todavía no tienen movimientos.</p>
      ) : (
        <>
          <div className="legend" aria-hidden="true">
            <span><i className="swatch income" /> Ingresos</span>
            <span><i className="swatch spend" /> Gastos</span>
          </div>
          <div
            className="compare"
            role="img"
            aria-label={totals
              .map((row) => `${monthLabel(row.mes)}: ingresos ${formatMoney(row.ingresos)}, gastos ${formatMoney(row.gastos)}`)
              .join('. ')}
          >
            {totals.map((row) => (
              <div className="compare-col" key={row.mes}>
                <div className="compare-bars">
                  <div className="compare-bar income" style={{ height: `${(row.ingresos / max) * 100}%` }} />
                  <div className="compare-bar spend" style={{ height: `${(row.gastos / max) * 100}%` }} />
                </div>
                <span className="hist-label">{monthShortLabel(row.mes)}</span>
              </div>
            ))}
          </div>

          <div className="table-wrap">
            <table className="compare-table">
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr-only">Concepto</span>
                  </th>
                  {totals.map((row) => (
                    <th scope="col" key={row.mes}>
                      {monthShortLabel(row.mes)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Ingresos</th>
                  {totals.map((row) => (
                    <td key={row.mes}>{formatMoney(row.ingresos)}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Gastos</th>
                  {totals.map((row) => (
                    <td key={row.mes}>{formatMoney(row.gastos)}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Cambio en gastos</th>
                  {totals.map((row, index) => (
                    <td key={row.mes} className="muted">
                      {index === 0 ? '—' : signed(percentChange(totals[index - 1].gastos, row.gastos))}
                    </td>
                  ))}
                </tr>
                <tr className="strong">
                  <th scope="row">Saldo</th>
                  {totals.map((row) => (
                    <td key={row.mes}>{formatMoney(row.saldo)}</td>
                  ))}
                </tr>
                {categories.length > 0 ? (
                  <tr className="divider">
                    <th scope="colgroup" colSpan={totals.length + 1}>
                      Gastos por categoría
                    </th>
                  </tr>
                ) : null}
                {categories.map((row) => (
                  <tr key={row.categoria}>
                    <th scope="row">{row.categoria}</th>
                    {row.montos.map((monto, index) => (
                      <td key={keys[index]}>{monto > 0 ? formatMoney(monto) : '—'}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}
