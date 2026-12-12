import { formatMoney, type DaySpend, type HistogramBin } from './domain'

export function DailyChart({ days }: { days: DaySpend[] }) {
  const spent = days.filter((day) => day.monto > 0)
  if (spent.length === 0) {
    return <p className="empty">Todavía no hay gastos en este mes.</p>
  }

  const width = 640
  const height = 210
  const padX = 16
  const padTop = 18
  const padBottom = 28
  const max = Math.max(...days.map((day) => day.monto))
  const innerW = width - padX * 2
  const innerH = height - padTop - padBottom
  const points = days.map((day, index) => {
    const x = padX + (days.length === 1 ? innerW / 2 : (index / (days.length - 1)) * innerW)
    const y = padTop + innerH - (day.monto / max) * innerH
    return { ...day, x, y }
  })
  const line = points.map((point) => `${point.x},${point.y}`).join(' ')
  const area = `${points[0].x},${padTop + innerH} ${line} ${points[points.length - 1].x},${padTop + innerH}`
  const peak = spent.reduce((best, day) => (day.monto > best.monto ? day : best), spent[0])
  const labels = points.filter((point, index) => index === 0 || index === points.length - 1 || point.dia % 5 === 0)

  return (
    <figure className="plot-wrap">
      <svg className="plot" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Gasto diario. El día ${peak.dia} fue el más alto, ${formatMoney(peak.monto)}.`}>
        <polygon points={area} className="plot-area" />
        <polyline points={line} className="plot-line" />
        {labels.map((point) => (
          <text key={point.fecha} x={point.x} y={height - 6} textAnchor="middle">
            {point.dia}
          </text>
        ))}
      </svg>
      <figcaption>
        El día {peak.dia} fue el más alto, {formatMoney(peak.monto)}.
      </figcaption>
    </figure>
  )
}

export function AmountHistogram({ bins }: { bins: HistogramBin[] }) {
  const total = bins.reduce((sum, bin) => sum + bin.count, 0)
  if (total === 0) {
    return <p className="empty">Todavía no hay gastos en este mes.</p>
  }
  const max = Math.max(...bins.map((bin) => bin.count))
  return (
    <div className="hist" role="img" aria-label={bins.map((bin) => `${bin.label}: ${bin.count}`).join('. ')}>
      {bins.map((bin) => (
        <div className="hist-col" key={bin.label}>
          <span className="hist-count">{bin.count}</span>
          <div className="hist-track">
            <div
              className="hist-bar"
              style={{ height: bin.count === 0 ? 0 : `${(bin.count / max) * 100}%` }}
            />
          </div>
          <span className="hist-label">{bin.label}</span>
        </div>
      ))}
    </div>
  )
}
