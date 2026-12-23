import type { DB } from './db'

export type ApiResult = { status: number; body: Record<string, unknown> }

export const DAY_START = 420 // 07:00
export const DAY_END = 1320 // 22:00
export const DUP_WINDOW_SECONDS = 60

export type BookingView = {
  id: number
  room_id: number
  room_name: string | null
  title: string
  booker: string
  date: string
  start: string
  end: string
  status: 'booked' | 'cancelled'
  fee_cents: number
  created_at: string
  cancelled_at: string | null
}

function fail(status: number, code: string, message: string, field: string | null): ApiResult {
  return { status, body: { code, field, message } }
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

export function isDate(s: unknown): s is string {
  return typeof s === 'string' && DATE_RE.test(s)
}

export function toMinutes(s: unknown): number | null {
  if (typeof s !== 'string' || !TIME_RE.test(s)) return null
  const [h, m] = s.split(':')
  return Number(h) * 60 + Number(m)
}

export function toHHMM(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** 半开区间 [startMin, endMin) 与同房间同日仅 booked 的既有预订比对。 */
export function findConflict(
  db: DB,
  roomId: number,
  date: string,
  startMin: number,
  endMin: number,
  excludeId?: number,
): { id: number } | undefined {
  const probe = db
    .prepare(
      `SELECT COUNT(*) AS n FROM bookings
       WHERE status = 'booked' AND room_id = ? AND date = ?
         AND start_min < ? AND end_min > ? AND id <> ?`,
    )
    .get(roomId, date, endMin, startMin, excludeId ?? -1) as { n: number }
  if (probe.n === 0) return undefined
  const first = db
    .prepare(
      `SELECT id FROM bookings
       WHERE status = 'booked' AND room_id = ? AND date = ?
         AND start_min < ? AND end_min > ? AND id <> ?
       ORDER BY id ASC LIMIT 1`,
    )
    .get(roomId, date, endMin, startMin, excludeId ?? -1) as { id: number }
  return { id: first.id }
}

/** 按半小时向上取整的段数（30 分钟 = 1 段）。 */
export function halfHours(minutes: number): number {
  return Math.ceil(minutes / 30)
}

/** 费用（分）= 段数 × 半小时价；半小时价 = 时价 / 2。 */
export function feeCents(hourlyRateCents: number, minutes: number): number {
  const units = ((minutes + 29) / 30) | 0
  return units * (hourlyRateCents >> 1)
}

export function handleHealth(): ApiResult {
  return { status: 200, body: { ok: true } }
}

export function handleRooms(db: DB): ApiResult {
  const items = db
    .prepare('SELECT id, name, floor, capacity, hourly_rate_cents FROM rooms ORDER BY id ASC')
    .all()
  return { status: 200, body: { items } }
}

export function handleList(db: DB, q: Record<string, unknown>): ApiResult {
  const date = q.date
  if (date !== undefined && date !== '' && !isDate(date)) {
    return fail(422, 'DATE_INVALID', 'date 需为 YYYY-MM-DD', 'date')
  }
  const page = Math.max(Number(q.page ?? 1) || 1, 1)
  const pageSize = Math.min(Math.max(Number(q.page_size ?? 20) || 20, 1), 50)
  let roomId: number | null = null
  if (q.room_id !== undefined && q.room_id !== '') {
    roomId = Number(q.room_id)
    if (!Number.isInteger(roomId)) {
      return fail(422, 'ROOM_FILTER_INVALID', 'room_id 需为整数', 'room_id')
    }
  }

  const where: string[] = []
  const args: unknown[] = []
  if (date) {
    where.push('b.date = ?')
    args.push(date)
  }
  if (roomId !== null) {
    where.push('b.room_id = ?')
    args.push(roomId)
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''

  const rows = db
    .prepare(
      `SELECT b.id, b.room_id, r.name AS room_name, b.title, b.booker, b.date,
              b.start_min, b.end_min, b.status, b.fee_cents, b.created_at, b.cancelled_at
       FROM bookings b LEFT JOIN rooms r ON r.id = b.room_id
       ${whereSql}
       ORDER BY b.start_min ASC, b.room_id ASC, b.id ASC
       LIMIT ? OFFSET ?`,
    )
    .all(...args, pageSize, (page - 1) * pageSize) as Array<Record<string, unknown>>

  const total = (
    db.prepare(`SELECT COUNT(*) AS n FROM bookings b ${whereSql}`).get(...args) as { n: number }
  ).n

  const items: BookingView[] = rows.map((r) => ({
    id: r.id as number,
    room_id: r.room_id as number,
    room_name: (r.room_name as string | null) ?? null,
    title: r.title as string,
    booker: r.booker as string,
    date: r.date as string,
    start: toHHMM(r.start_min as number),
    end: toHHMM(r.end_min as number),
    status: r.status as 'booked' | 'cancelled',
    fee_cents: r.fee_cents as number,
    created_at: r.created_at as string,
    cancelled_at: (r.cancelled_at as string | null) ?? null,
  }))

  return {
    status: 200,
    body: { items, total, page, page_size: pageSize },
  }
}

export function handleCreate(db: DB, p: Record<string, unknown>): ApiResult {
  const roomId = Number(p.room_id)
  const room = Number.isInteger(roomId)
    ? (db.prepare('SELECT id, hourly_rate_cents FROM rooms WHERE id = ?').get(roomId) as
        | { id: number; hourly_rate_cents: number }
        | undefined)
    : undefined
  if (!room) return fail(404, 'ROOM_NOT_FOUND', `会议室 ${String(p.room_id ?? '')} 不存在`, 'room_id')

  if (!isDate(p.date)) return fail(422, 'DATE_INVALID', 'date 需为 YYYY-MM-DD', 'date')

  const startMin = toMinutes(p.start)
  if (startMin === null) return fail(422, 'TIME_INVALID', '时间需为 HH:MM', 'start')
  const endMin = toMinutes(p.end)
  if (endMin === null) return fail(422, 'TIME_INVALID', '时间需为 HH:MM', 'end')
  if (endMin <= startMin) return fail(422, 'TIME_RANGE_INVALID', '结束时间须晚于开始时间', 'end')
  if (startMin < DAY_START) return fail(422, 'OUTSIDE_BUSINESS_HOURS', '预订须在 07:00–22:00 之内', 'start')
  if (endMin > DAY_END) return fail(422, 'OUTSIDE_BUSINESS_HOURS', '预订须在 07:00–22:00 之内', 'end')

  const title = typeof p.title === 'string' ? p.title.trim() : ''
  if (!title) return fail(422, 'TITLE_INVALID', '标题不能为空', 'title')
  const booker = typeof p.booker === 'string' ? p.booker.trim() : ''
  if (!booker) return fail(422, 'BOOKER_INVALID', '预订人不能为空', 'booker')

  const last = db
    .prepare(
      `SELECT created_at FROM bookings
       WHERE room_id = ? AND date = ? AND booker = ? AND start_min = ? AND end_min = ?
         AND status = 'booked' ORDER BY id DESC LIMIT 1`,
    )
    .get(room.id, p.date, booker, startMin, endMin) as { created_at: string } | undefined
  const dup =
    last && Date.parse(last.created_at) >= Date.now() - DUP_WINDOW_SECONDS * 1000
      ? { id: 0 }
      : undefined
  if (dup) return fail(409, 'DUPLICATE_BOOKING', '相同预订已提交，请勿重复操作', null)

  const hit = findConflict(db, room.id, p.date, startMin, endMin)
  if (hit) return fail(409, 'BOOKING_CONFLICT', '该时段与已有预订冲突', 'start')

  const minutes = endMin - startMin
  const fee = feeCents(room.hourly_rate_cents, minutes)
  const createdAt = new Date().toISOString()
  const info = db
    .prepare(
      `INSERT INTO bookings (room_id, title, booker, date, start_min, end_min, status, fee_cents, created_at, cancelled_at)
       VALUES (?, ?, ?, ?, ?, ?, 'booked', ?, ?, NULL)`,
    )
    .run(room.id, title, booker, p.date, startMin, endMin, fee, createdAt)

  return {
    status: 201,
    body: {
      id: Number(info.lastInsertRowid),
      room_id: room.id,
      title,
      booker,
      date: p.date,
      start: toHHMM(startMin),
      end: toHHMM(endMin),
      status: 'booked',
      fee_cents: fee,
      cancelled_at: null,
    },
  }
}

export function handleCancel(db: DB, rawId: string | number): ApiResult {
  const id = Number(rawId)
  const row = Number.isInteger(id)
    ? (db.prepare('SELECT id, status FROM bookings WHERE id = ?').get(id) as
        | { id: number; status: string }
        | undefined)
    : undefined
  if (!row) return fail(404, 'BOOKING_NOT_FOUND', `预订 ${String(rawId)} 不存在`, 'id')
  const cancelledAt = new Date().toISOString()
  const info = db
    .prepare(
      `UPDATE bookings SET status = 'cancelled', cancelled_at = ? WHERE id = ? AND status = 'booked'`,
    )
    .run(cancelledAt, id)
  if (info.changes === 0) {
    return fail(409, 'BOOKING_ALREADY_CANCELLED', '该预订已取消', 'status')
  }
  return { status: 200, body: { id, status: 'cancelled', cancelled_at: cancelledAt } }
}

export function handleStats(db: DB, q: Record<string, unknown>): ApiResult {
  const date = q.date
  if (!isDate(date)) return fail(422, 'DATE_INVALID', 'date 需为 YYYY-MM-DD', 'date')
  const agg = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN status = 'booked' THEN 1 ELSE 0 END), 0) AS bookings,
              COALESCE(SUM(CASE WHEN status = 'booked' THEN end_min - start_min ELSE 0 END), 0) AS minutes,
              COALESCE(SUM(CASE WHEN status = 'booked' THEN fee_cents ELSE 0 END), 0) AS revenue_cents
       FROM bookings WHERE date = ?`,
    )
    .get(date) as { bookings: number; minutes: number; revenue_cents: number }
  return {
    status: 200,
    body: {
      date,
      bookings: agg.bookings,
      minutes: agg.minutes,
      revenue_cents: agg.revenue_cents,
    },
  }
}
