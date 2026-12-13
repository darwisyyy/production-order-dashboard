const day = 86_400_000
const maxUrgency = 70
const pointsPerDay = 5
const unitsPerPoint = 10
const maxVolume = 30

// Order rows are ranked in SQLite before pagination. The bound value is the plant date.
export const priorityScoreSql = `CASE WHEN status <> 'Completed' THEN
  MAX(0, ${maxUrgency} - MAX(0, julianday(dueDate) - julianday(?)) * ${pointsPerDay})
  + MIN(${maxVolume}, (quantity + ${unitsPerPoint - 1}) / ${unitsPerPoint}) END`

export function utcDate(time = Date.now()) {
  return new Date(time).toISOString().slice(0, 10)
}

export function dateAfter(date, days) {
  return utcDate(Date.parse(date) + days * day)
}

export function plantCalendar(timeZone) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  })
  return (time = Date.now()) => {
    const parts = Object.fromEntries(formatter.formatToParts(time).map(({ type, value }) => [type, value]))
    return `${parts.year}-${parts.month}-${parts.day}`
  }
}

export function priorityBreakdown(order, now = Date.now()) {
  if (order.status === 'Completed') return null
  const daysUntilDue = Date.parse(order.dueDate) / day - Math.floor(now / day)
  const urgency = Math.max(0, maxUrgency - Math.max(0, daysUntilDue) * pointsPerDay)
  const volume = Math.min(maxVolume, Math.ceil(order.quantity / unitsPerPoint))
  return { urgency, volume }
}

export function priorityScore(order, now = Date.now()) {
  const points = priorityBreakdown(order, now)
  return points ? points.urgency + points.volume : null
}
