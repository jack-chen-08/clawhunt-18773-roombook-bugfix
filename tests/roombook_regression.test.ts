import { beforeEach, describe, expect, it } from 'vitest'
import {
  db,
  freshDb,
  handleCancel,
  handleHealth,
  handleList,
  handleRooms,
  handleStats,
  post,
} from './helpers'

beforeEach(() => {
  freshDb()
})

describe('R0 既有行为回归（starter 必绿）', () => {
  it('R0-1 会议室列表固定 6 间且按 id 升序', () => {
    const r = handleRooms(db())
    expect(r.status).toBe(200)
    const items = r.body.items as Array<{ id: number; hourly_rate_cents: number }>
    expect(items.map((x) => x.id)).toEqual([1, 2, 3, 4, 5, 6])
    expect(items[0].hourly_rate_cents).toBe(3000)
    expect(items[3].hourly_rate_cents).toBe(6000)
  })

  it('R0-2 正常创建预订返回 201 与完整字段', () => {
    const r = post({
      room_id: 5,
      date: '2026-03-04',
      start: '10:00',
      end: '11:00',
      title: '周会演练',
      booker: '温言',
    })
    expect(r.status).toBe(201)
    expect(r.body.status).toBe('booked')
    expect(r.body.start).toBe('10:00')
    expect(r.body.end).toBe('11:00')
    expect(r.body.room_id).toBe(5)
    expect(typeof r.body.id).toBe('number')
    expect(r.body.id as number).toBeGreaterThan(18)
    // room 5 = 3600 分/时，60 分钟 = 2 段 × 1800 = 3600
    expect(r.body.fee_cents).toBe(3600)
  })

  it('R0-3 日期格式非法返回 422 DATE_INVALID', () => {
    const r = post({
      room_id: 1,
      date: '2026/03/04',
      start: '09:00',
      end: '10:00',
      title: '格式检查',
      booker: '陈曦',
    })
    expect(r.status).toBe(422)
    expect(r.body).toEqual({ code: 'DATE_INVALID', field: 'date', message: 'date 需为 YYYY-MM-DD' })
  })

  it('R0-4 会议室不存在返回 404 ROOM_NOT_FOUND', () => {
    const r = post({
      room_id: 999,
      date: '2026-03-04',
      start: '09:00',
      end: '10:00',
      title: '幽灵会议室',
      booker: '陈曦',
    })
    expect(r.status).toBe(404)
    expect(r.body).toEqual({
      code: 'ROOM_NOT_FOUND',
      field: 'room_id',
      message: '会议室 999 不存在',
    })
  })

  it('R0-5 按日期列表返回当日全部条目与正确 total', () => {
    const r = handleList(db(), { date: '2026-03-04', page: 1, page_size: 50 })
    expect(r.status).toBe(200)
    expect(r.body.total).toBe(3)
    const items = r.body.items as Array<{ id: number; date: string }>
    expect(items).toHaveLength(3)
    expect(items.every((x) => x.date === '2026-03-04')).toBe(true)
  })

  it('R0-6 health 返回 ok', () => {
    const r = handleHealth()
    expect(r.status).toBe(200)
    expect(r.body).toEqual({ ok: true })
  })

  it('R0-7 空日期统计为全零', () => {
    const r = handleStats(db(), { date: '2026-03-09' })
    expect(r.status).toBe(200)
    expect(r.body.bookings).toBe(0)
    expect(r.body.minutes).toBe(0)
    expect(r.body.revenue_cents).toBe(0)
  })

  it('R0-8 取消已存在预订单返回 200 且状态变为 cancelled', () => {
    const r = handleCancel(db(), 16)
    expect(r.status).toBe(200)
    expect(r.body.id).toBe(16)
    expect(r.body.status).toBe('cancelled')
    const row = db().prepare('SELECT status FROM bookings WHERE id = 16').get() as {
      status: string
    }
    expect(row.status).toBe('cancelled')
  })

  it('R0-9 营业时段与时间区间校验保持不变', () => {
    const early = post({
      room_id: 1,
      date: '2026-03-04',
      start: '06:30',
      end: '07:30',
      title: '太早',
      booker: '陈曦',
    })
    expect(early.status).toBe(422)
    expect(early.body).toEqual({
      code: 'OUTSIDE_BUSINESS_HOURS',
      field: 'start',
      message: '预订须在 07:00–22:00 之内',
    })

    const late = post({
      room_id: 1,
      date: '2026-03-04',
      start: '21:30',
      end: '22:30',
      title: '太晚',
      booker: '陈曦',
    })
    expect(late.status).toBe(422)
    expect(late.body).toEqual({
      code: 'OUTSIDE_BUSINESS_HOURS',
      field: 'end',
      message: '预订须在 07:00–22:00 之内',
    })

    const reversed = post({
      room_id: 1,
      date: '2026-03-04',
      start: '11:00',
      end: '10:00',
      title: '倒挂',
      booker: '陈曦',
    })
    expect(reversed.status).toBe(422)
    expect(reversed.body).toEqual({
      code: 'TIME_RANGE_INVALID',
      field: 'end',
      message: '结束时间须晚于开始时间',
    })
  })

  it('R0-10 时间格式非法返回 422 TIME_INVALID', () => {
    const r = post({
      room_id: 1,
      date: '2026-03-04',
      start: '9:00',
      end: '10:00',
      title: '格式检查',
      booker: '陈曦',
    })
    expect(r.status).toBe(422)
    expect(r.body).toEqual({ code: 'TIME_INVALID', field: 'start', message: '时间需为 HH:MM' })
  })
})
