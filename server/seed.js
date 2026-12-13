import { plantCalendar } from './priority.js'
import { openOrders } from './orders.js'
import { sampleOrders } from './sample-orders.js'

const today = plantCalendar(process.env.PLANT_TIME_ZONE || 'UTC')()

const orders = openOrders()
try {
  const added = orders.seedManager(sampleOrders(today))
  console.log(added ? `Added ${added} sample orders to the manager workspace.` : 'The manager workspace already has enough orders.')
} finally {
  orders.close()
}
