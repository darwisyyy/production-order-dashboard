import { statuses } from '../shared/status.js'

export class ValidationError extends Error {}
export class OrderNumberConflict extends Error {}

export function positiveInteger(value, max = Number.MAX_SAFE_INTEGER) {
  const number = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value
  if (!Number.isSafeInteger(number) || number < 1 || number > max) {
    return null
  }
  return number
}

export function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false
  const date = new Date(value)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function validateNewOrder(body) {
  const productName = typeof body?.productName === 'string' ? body.productName.trim() : ''
  if (productName.length < 1 || productName.length > 120) {
    throw new ValidationError('Enter a product name between 1 and 120 characters.')
  }
  const { quantity, dueDate } = body
  if (typeof quantity !== 'number' || !positiveInteger(quantity, 2147483647)) {
    throw new ValidationError('Quantity must be a whole number between 1 and 2,147,483,647.')
  }
  if (!isCalendarDate(dueDate)) throw new ValidationError('Due date must be a valid calendar date in YYYY-MM-DD format.')
  return { productName, quantity, dueDate }
}

export function validateStatus(body) {
  if (!statuses.includes(body?.status)) {
    throw new ValidationError('Status must be Pending, In Progress, or Completed.')
  }
  return body.status
}

export function validateOrderUpdate(body, current) {
  const fields = ['orderNumber', 'productName', 'quantity', 'status', 'dueDate']
  if (!body || !fields.some((field) => Object.hasOwn(body, field))) {
    throw new ValidationError('Include at least one order field to update.')
  }
  const order = { ...current, ...body }
  if (typeof order.orderNumber !== 'number' || positiveInteger(order.orderNumber) === null) {
    throw new ValidationError('Order ID must be a positive whole number.')
  }
  return { ...validateNewOrder(order), orderNumber: order.orderNumber, status: validateStatus(order) }
}
