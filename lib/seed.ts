export type SeedRoom = {
  id: number
  name: string
  floor: number
  capacity: number
  hourly_rate_cents: number
}

export type SeedBooking = {
  id: number
  room_id: number
  title: string
  booker: string
  date: string
  start_min: number
  end_min: number
  status: 'booked' | 'cancelled'
  fee_cents: number
  created_at: string
  cancelled_at: string | null
}

/** 6 间会议室；hourly_rate_cents 均为偶数，半小时价 = hourly_rate_cents / 2。 */
export const SEED_ROOMS: SeedRoom[] = [
  { id: 1, name: '松风厅', floor: 3, capacity: 6, hourly_rate_cents: 3000 },
  { id: 2, name: '竹影厅', floor: 3, capacity: 10, hourly_rate_cents: 4500 },
  { id: 3, name: '云起厅', floor: 5, capacity: 4, hourly_rate_cents: 2400 },
  { id: 4, name: '星河厅', floor: 5, capacity: 12, hourly_rate_cents: 6000 },
  { id: 5, name: '听雨厅', floor: 2, capacity: 8, hourly_rate_cents: 3600 },
  { id: 6, name: '望岳厅', floor: 2, capacity: 20, hourly_rate_cents: 4800 },
]

/** 18 条历史预订：2026-03-02 九条（含 1 条已取消）、2026-03-03 六条、2026-03-04 三条。 */
export const SEED_BOOKINGS: SeedBooking[] = [
  { id: 1, room_id: 1, title: '周会', booker: '陈曦', date: '2026-03-02', start_min: 540, end_min: 600, status: 'booked', fee_cents: 3000, created_at: '2026-02-25T02:00:00Z', cancelled_at: null },
  { id: 2, room_id: 1, title: '客户拜访', booker: '林岸', date: '2026-03-02', start_min: 660, end_min: 720, status: 'cancelled', fee_cents: 3000, created_at: '2026-02-25T02:05:00Z', cancelled_at: '2026-02-27T09:00:00Z' },
  { id: 3, room_id: 1, title: '需求评审', booker: '陈曦', date: '2026-03-02', start_min: 840, end_min: 930, status: 'booked', fee_cents: 4500, created_at: '2026-02-25T02:10:00Z', cancelled_at: null },
  { id: 4, room_id: 2, title: '面试', booker: '何雨', date: '2026-03-02', start_min: 600, end_min: 660, status: 'booked', fee_cents: 4500, created_at: '2026-02-25T03:00:00Z', cancelled_at: null },
  { id: 5, room_id: 3, title: '站会', booker: '赵起', date: '2026-03-02', start_min: 840, end_min: 900, status: 'booked', fee_cents: 2400, created_at: '2026-02-25T03:10:00Z', cancelled_at: null },
  { id: 6, room_id: 2, title: '架构讨论', booker: '何雨', date: '2026-03-02', start_min: 840, end_min: 900, status: 'booked', fee_cents: 4500, created_at: '2026-02-25T03:20:00Z', cancelled_at: null },
  { id: 7, room_id: 3, title: '一对一', booker: '赵起', date: '2026-03-02', start_min: 960, end_min: 990, status: 'booked', fee_cents: 1200, created_at: '2026-02-25T03:30:00Z', cancelled_at: null },
  { id: 8, room_id: 4, title: '季度复盘', booker: '沈观', date: '2026-03-02', start_min: 480, end_min: 540, status: 'booked', fee_cents: 6000, created_at: '2026-02-25T04:00:00Z', cancelled_at: null },
  { id: 9, room_id: 4, title: '培训', booker: '沈观', date: '2026-03-02', start_min: 1080, end_min: 1200, status: 'booked', fee_cents: 12000, created_at: '2026-02-25T04:10:00Z', cancelled_at: null },
  { id: 10, room_id: 1, title: '迭代计划', booker: '陈曦', date: '2026-03-03', start_min: 540, end_min: 630, status: 'booked', fee_cents: 4500, created_at: '2026-02-26T02:00:00Z', cancelled_at: null },
  { id: 11, room_id: 2, title: '供应商沟通', booker: '何雨', date: '2026-03-03', start_min: 780, end_min: 840, status: 'booked', fee_cents: 4500, created_at: '2026-02-26T02:10:00Z', cancelled_at: null },
  { id: 12, room_id: 3, title: '快问快答', booker: '赵起', date: '2026-03-03', start_min: 900, end_min: 930, status: 'booked', fee_cents: 1200, created_at: '2026-02-26T02:20:00Z', cancelled_at: null },
  { id: 13, room_id: 5, title: '晨会', booker: '温言', date: '2026-03-03', start_min: 570, end_min: 600, status: 'booked', fee_cents: 1800, created_at: '2026-02-26T02:30:00Z', cancelled_at: null },
  { id: 14, room_id: 5, title: '客户演示', booker: '温言', date: '2026-03-03', start_min: 600, end_min: 660, status: 'booked', fee_cents: 3600, created_at: '2026-02-26T02:40:00Z', cancelled_at: null },
  { id: 15, room_id: 6, title: '全员会', booker: '沈观', date: '2026-03-03', start_min: 960, end_min: 1080, status: 'booked', fee_cents: 9600, created_at: '2026-02-26T02:50:00Z', cancelled_at: null },
  { id: 16, room_id: 1, title: '早间朗读', booker: '陈曦', date: '2026-03-04', start_min: 420, end_min: 480, status: 'booked', fee_cents: 3000, created_at: '2026-02-27T02:00:00Z', cancelled_at: null },
  { id: 17, room_id: 2, title: '午餐会', booker: '何雨', date: '2026-03-04', start_min: 720, end_min: 750, status: 'booked', fee_cents: 2250, created_at: '2026-02-27T02:10:00Z', cancelled_at: null },
  { id: 18, room_id: 6, title: '外部审计', booker: '沈观', date: '2026-03-04', start_min: 540, end_min: 720, status: 'booked', fee_cents: 14400, created_at: '2026-02-27T02:20:00Z', cancelled_at: null },
]
