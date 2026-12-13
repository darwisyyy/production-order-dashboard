import { defaultSortDirection, orderPageSize, sortOptions, windowOptions } from '../shared/order-queue.js'
import { utcDate } from './priority.js'
import { isCalendarDate, positiveInteger, validateStatus, ValidationError } from './validation.js'

function cursorFor(value, sort) {
  if (value === undefined) return null
  if (sort === 'newest') {
    const id = positiveInteger(value)
    if (id !== null) return { id }
  } else if (typeof value === 'string' && value.length <= 40) {
    const parts = value.split(':')
    if (sort === 'due' && parts.length === 2 && isCalendarDate(parts[0])) {
      const id = positiveInteger(parts[1])
      if (id !== null) return { date: parts[0], id }
    }
    if (sort === 'priority' && parts.length === 3 && isCalendarDate(parts[0]) && /^(-1|[0-9]{1,2}|10[01])$/.test(parts[1])) {
      const id = positiveInteger(parts[2])
      if (id !== null) return { day: parts[0], score: Number(parts[1]), id }
    }
  }
  throw new ValidationError('Use the before cursor returned for this sort order.')
}

export function readOrderQuery(query, today = utcDate()) {
  const { sort = 'newest', window = 'any', q = '' } = query
  const direction = query.direction ?? defaultSortDirection(sort)
  const limit = query.limit === undefined ? orderPageSize : positiveInteger(query.limit, 100)
  if (limit === null) throw new ValidationError('Page size must be from 1 to 100.')
  if (typeof sort !== 'string' || !Object.hasOwn(sortOptions, sort)) throw new ValidationError('Choose a supported sort order.')
  if (direction !== 'asc' && direction !== 'desc') throw new ValidationError('Sort direction must be asc or desc.')
  if (typeof window !== 'string' || !Object.hasOwn(windowOptions, window)) throw new ValidationError('Choose a supported due date filter.')
  if (typeof q !== 'string' || q.length > 120) throw new ValidationError('Search must be 120 characters or fewer.')
  const dueFrom = query.dueFrom ?? query.dueTo
  const dueTo = query.dueTo ?? query.dueFrom
  if (dueFrom !== undefined && (!isCalendarDate(dueFrom) || !isCalendarDate(dueTo))) {
    throw new ValidationError('Enter valid due dates in YYYY-MM-DD format.')
  }
  if (dueFrom > dueTo) throw new ValidationError('The start date must be on or before the end date.')
  const status = query.status === undefined ? undefined : validateStatus(query)
  const before = cursorFor(query.before, sort)
  return { limit, status, sort, direction, window, dueFrom, dueTo, search: q.trim(), before, today: before?.day ?? today }
}
