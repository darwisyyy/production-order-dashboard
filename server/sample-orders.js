import { dateAfter } from './priority.js'

const samples = [
  ['Packaging insert', 480, 'Completed', 2],
  ['Mounting plate', 160, 'Completed', 3],
  ['Bearing housing', 75, 'In Progress', 4],
  ['Conveyor roller', 120, 'Pending', -2],
  ['Control panel enclosure', 40, 'In Progress', 6],
  ['Aluminium bracket', 240, 'Pending', 8],
  ['Stainless spacer', 320, 'Pending', 11],
  ['Gearbox cover', 55, 'In Progress', 2],
  ['Drive shaft', 80, 'Pending', -3],
  ['Cable guide', 600, 'Completed', -4],
  ['Valve seat', 180, 'Pending', 0],
  ['Hydraulic manifold', 24, 'In Progress', 1],
  ['Sensor bracket', 260, 'Pending', 7],
  ['Terminal block', 440, 'Completed', -1],
  ['Coupling insert', 96, 'In Progress', 3],
  ['Motor end cap', 75, 'Pending', 9],
  ['Roller axle', 150, 'Pending', 2],
  ['Inspection jig', 12, 'Completed', 0],
  ['Seal retainer', 310, 'In Progress', 4],
  ['Timing pulley', 84, 'Pending', 6],
  ['Pneumatic adapter', 190, 'Pending', 10],
  ['Filter frame', 110, 'In Progress', 1],
  ['Access panel', 38, 'Completed', -2],
  ['Threaded bushing', 540, 'Pending', 5],
  ['Support rail', 90, 'Pending', 14],
  ['Tool holder', 35, 'In Progress', 7],
  ['Pump impeller', 50, 'Pending', -1],
  ['Heat sink', 200, 'Completed', 1],
  ['Guide block', 132, 'Pending', 12],
  ['Dust shield', 155, 'In Progress', 5],
  ['Positioning pin', 740, 'Pending', 3],
  ['Safety interlock mount', 60, 'Pending', 4],
]

export function sampleOrders(today) {
  return samples.map(([productName, quantity, status, days]) => ({ productName, quantity, status, dueDate: dateAfter(today, days) }))
}
