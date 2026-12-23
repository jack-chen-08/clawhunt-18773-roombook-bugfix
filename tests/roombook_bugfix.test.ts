import { beforeEach, describe, expect, it } from 'vitest'
import { db, freshDb, handleCancel, handleList, handleStats, post } from './helpers'

beforeEach(() => {
  freshDb()
})

const P = (over: Record<string, unknown>) =>
  post({ room_id: 1, date: '2026-03-02', booker: '陈曦', title: '联调', ...over })

describe('F1 冲突判定：半开区间 [start, end)', () => {
  it('F1-1 紧邻时段不冲突（09:00–10:00 后接 10:00–11:00 可订）', () => {
    const r = P({ start: '10:00', end: '11:00' })
    expect(r.status).toBe(201)
    expect(r.body.start).toBe('10:00')
    expect(r.body.end).toBe('11:00')
  })

  it('F1-2 前接时段不冲突（09:00–10:00 之前接 08:00–09:00 可订）', () => {
    const r = P({ start: '08:00', end: '09:00' })
    expect(r.status).toBe(201)
    expect(r.body.start).toBe('08:00')
    expect(r.body.end).toBe('09:00')
  })
})

describe('F2 已取消预订不占位', () => {
  it('F2-1 已取消的 11:00–12:00 可被重新预订', () => {
    const r = P({ start: '11:00', end: '12:00' })
    expect(r.status).toBe(201)
    expect(r.body.status).toBe('booked')
  })

  it('F2-2 重订成功后该时段恢复占位，再叠一段被拒', () => {
    expect(P({ start: '11:00', end: '12:00' }).status).toBe(201)
    const r = P({ start: '11:30', end: '12:30', booker: '林岸' })
    expect(r.status).toBe(409)
    expect(r.body).toEqual({
      code: 'BOOKING_CONFLICT',
      field: 'start',
      message: '该时段与已有预订冲突',
    })
  })
})

describe('F3 费用按半小时向上取整', () => {
  it('F3-1 30 分钟按 1 段计费（松风厅 3000/时 → 1500 分）', () => {
    const r = P({ start: '13:00', end: '13:30' })
    expect(r.status).toBe(201)
    expect(r.body.fee_cents).toBe(1500)
  })

  it('F3-2 75 分钟按 3 段计费（4500 分）', () => {
    const r = P({ start: '15:45', end: '17:00' })
    expect(r.status).toBe(201)
    expect(r.body.fee_cents).toBe(4500)
  })
})

describe('F4 列表分页与过滤', () => {
  it('F4-1 page=2 返回余下条目且与第 1 页不重复', () => {
    const p1 = handleList(db(), { date: '2026-03-02', page: 1, page_size: 5 })
    const p2 = handleList(db(), { date: '2026-03-02', page: 2, page_size: 5 })
    expect(p1.status).toBe(200)
    expect(p2.status).toBe(200)
    expect(p1.body.total).toBe(9)
    expect(p2.body.total).toBe(9)
    expect(p2.body.page).toBe(2)
    const ids1 = (p1.body.items as Array<{ id: number }>).map((x) => x.id)
    const ids2 = (p2.body.items as Array<{ id: number }>).map((x) => x.id)
    expect(ids1).toHaveLength(5)
    expect(ids2).toHaveLength(4)
    expect(new Set([...ids1, ...ids2]).size).toBe(9)
  })

  it('F4-2 page=3&page_size=4 返回最后 1 条', () => {
    const r = handleList(db(), { date: '2026-03-02', page: 3, page_size: 4 })
    expect(r.status).toBe(200)
    expect(r.body.total).toBe(9)
    expect(r.body.items as Array<{ id: number }>).toHaveLength(1)
    // page_size 超上限被钳到 50 并回显生效值
    const big = handleList(db(), { date: '2026-03-02', page: 1, page_size: 999 })
    expect(big.status).toBe(200)
    expect(big.body.page_size).toBe(50)
  })

  it('F4-3 带 room_id 过滤时 total 只计该会议室', () => {
    const r = handleList(db(), { date: '2026-03-02', room_id: 1, page: 1, page_size: 50 })
    expect(r.status).toBe(200)
    expect(r.body.total).toBe(3)
    const items = r.body.items as Array<{ id: number; room_id: number }>
    expect(items).toHaveLength(3)
    expect(items.every((x) => x.room_id === 1)).toBe(true)
    // room_id 非整数 → 422 ROOM_FILTER_INVALID
    const bad = handleList(db(), { date: '2026-03-02', room_id: 'abc' as unknown as number, page: 1, page_size: 20 })
    expect(bad.status).toBe(422)
    expect(bad.body.code).toBe('ROOM_FILTER_INVALID')
  })
})

describe('F5 排序稳定', () => {
  it('F5-1 按 start_min、room_id、id 升序', () => {
    const r = handleList(db(), {
      date: '2026-03-02',
      room_id: undefined,
      page: 1,
      page_size: 50,
    } as Record<string, unknown>)
    expect(r.status).toBe(200)
    const ids = (r.body.items as Array<{ id: number }>).map((x) => x.id)
    expect(ids).toEqual([8, 1, 4, 2, 3, 6, 5, 7, 9])
  })
})

describe('F6 取消状态机', () => {
  it('F6-1 重复取消返回 409 BOOKING_ALREADY_CANCELLED', () => {
    const r = handleCancel(db(), 2)
    expect(r.status).toBe(409)
    expect(r.body).toEqual({
      code: 'BOOKING_ALREADY_CANCELLED',
      field: 'status',
      message: '该预订已取消',
    })
  })

  it('F6-2 取消回执与落库都带 cancelled_at', () => {
    const r = handleCancel(db(), 1)
    expect(r.status).toBe(200)
    expect(r.body.status).toBe('cancelled')
    const ts = r.body.cancelled_at as string
    expect(typeof ts).toBe('string')
    expect(Number.isNaN(Date.parse(ts))).toBe(false)
    const row = db().prepare('SELECT cancelled_at FROM bookings WHERE id = 1').get() as {
      cancelled_at: string | null
    }
    expect(row.cancelled_at).toBe(ts)
  })
})

describe('F7 重复提交保护', () => {
  it('F7-1 同预订人 60 秒内重复提交返回 409 DUPLICATE_BOOKING', () => {
    const first = P({ start: '13:00', end: '13:30', title: '重复保护' })
    expect(first.status).toBe(201)
    const second = P({ start: '13:00', end: '13:30', title: '重复保护' })
    expect(second.status).toBe(409)
    expect(second.body).toEqual({
      code: 'DUPLICATE_BOOKING',
      field: null,
      message: '相同预订已提交，请勿重复操作',
    })
    const other = P({ start: '13:00', end: '13:30', title: '重复保护', booker: '林岸' })
    expect(other.status).toBe(409)
    expect(other.body.code).toBe('BOOKING_CONFLICT')
    // 60 秒窗口之外的同 slot 同 booker 旧预订不触发重复提交（应落到冲突判定）
    const old = new Date(Date.now() - 5 * 60 * 1000).toISOString()
    db()
      .prepare(
        `INSERT INTO bookings (room_id, title, booker, date, start_min, end_min, status, fee_cents, created_at, cancelled_at)
         VALUES (?, ?, ?, ?, ?, ?, 'booked', ?, ?, NULL)`,
      )
      .run(2, '旧预订', '陈曦', '2026-03-02', 1050, 1110, 4500, old)
    const later = P({ room_id: 2, start: '17:30', end: '18:30', title: '窗口外', booker: '陈曦' })
    expect(later.status).toBe(409)
    expect(later.body.code).toBe('BOOKING_CONFLICT')
  })
})

describe('P 边界与性能', () => {
  it('P1 分页查询 200 次结果稳定且 p95 不超过 40ms', () => {
    for (let i = 0; i < 20; i += 1) {
      handleList(db(), { date: '2026-03-02', page: 2, page_size: 5 })
    }
    const samples: number[] = []
    for (let i = 0; i < 200; i += 1) {
      const t0 = process.hrtime.bigint()
      const r = handleList(db(), { date: '2026-03-02', page: 2, page_size: 5 })
      const ms = Number(process.hrtime.bigint() - t0) / 1e6
      expect(r.body.items as Array<{ id: number }>).toHaveLength(4)
      samples.push(ms)
    }
    samples.sort((a, b) => a - b)
    const p95 = samples[Math.ceil(samples.length * 0.95) - 1]
    expect(p95).toBeLessThanOrEqual(40)
  })

  it('P2 当日统计只计 booked 且费用按半小时取整累计', () => {
    const base = handleStats(db(), { date: '2026-03-02' })
    expect(base.status).toBe(200)
    expect(base.body).toEqual({
      date: '2026-03-02',
      bookings: 8,
      minutes: 540,
      revenue_cents: 38100,
    })
    expect(P({ start: '13:00', end: '13:30' }).status).toBe(201)
    const after = handleStats(db(), { date: '2026-03-02' })
    expect(after.body).toEqual({
      date: '2026-03-02',
      bookings: 9,
      minutes: 570,
      revenue_cents: 39600,
    })
    expect(handleCancel(db(), 1).status).toBe(200)
    const cancelled = handleStats(db(), { date: '2026-03-02' })
    expect(cancelled.body).toEqual({
      date: '2026-03-02',
      bookings: 8,
      minutes: 510,
      revenue_cents: 36600,
    })
  })
})
