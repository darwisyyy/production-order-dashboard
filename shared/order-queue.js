export const orderPageSize = 10

export const sortOptions = {
  newest: 'Order ID',
  due: 'Due date',
  priority: 'Priority',
}

export function defaultSortDirection(sort) {
  return sort === 'due' ? 'asc' : 'desc'
}

export const windowOptions = {
  any: 'Any due date',
  open: 'Open orders',
  overdue: 'Overdue',
  upcoming: 'Due in 7 days',
}
