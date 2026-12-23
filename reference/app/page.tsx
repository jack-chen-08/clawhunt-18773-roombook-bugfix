'use client'

import { useCallback, useEffect, useState } from 'react'

type Room = {
  id: number
  name: string
  floor: number
  capacity: number
  hourly_rate_cents: number
}

type Booking = {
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
  cancelled_at: string | null
}

type Stats = { bookings: number; minutes: number; revenue_cents: number }

function money(cents: number): string {
  return (cents / 100).toFixed(2)
}

export default function Page() {
  const [date, setDate] = useState('2026-03-02')
  const [rooms, setRooms] = useState<Room[]>([])
  const [roomId, setRoomId] = useState(1)
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('10:00')
  const [title, setTitle] = useState('')
  const [booker, setBooker] = useState('陈曦')
  const [bookings, setBookings] = useState<Booking[]>([])
  const [total, setTotal] = useState(0)
  const [stats, setStats] = useState<Stats>({ bookings: 0, minutes: 0, revenue_cents: 0 })
  const [okMsg, setOkMsg] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const load = useCallback(async (d: string, rid: number) => {
    const [rb, sb] = await Promise.all([
      fetch(`/api/bookings?date=${d}&room_id=${rid}&page=1&page_size=50`),
      fetch(`/api/stats?date=${d}`),
    ])
    const rj = (await rb.json()) as { items?: Booking[]; total?: number }
    setBookings(rj.items ?? [])
    setTotal(rj.total ?? 0)
    const sj = (await sb.json()) as Partial<Stats>
    setStats({
      bookings: sj.bookings ?? 0,
      minutes: sj.minutes ?? 0,
      revenue_cents: sj.revenue_cents ?? 0,
    })
  }, [])

  useEffect(() => {
    fetch('/api/rooms')
      .then((r) => r.json())
      .then((j: { items?: Room[] }) => {
        if (j.items && j.items.length) setRooms(j.items)
      })
  }, [])

  useEffect(() => {
    void load(date, roomId)
  }, [date, roomId, load])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setOkMsg('')
    setError('')
    setSubmitting(true)
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ room_id: roomId, date, start, end, title, booker }),
      })
      const j = (await res.json()) as { message?: string }
      if (!res.ok) {
        setError(j.message ?? '提交失败')
        return
      }
      setOkMsg('已预订')
      setTitle('')
      await load(date, roomId)
    } finally {
      setSubmitting(false)
    }
  }

  async function cancel(id: number) {
    setOkMsg('')
    setError('')
    const res = await fetch(`/api/bookings/${id}`, { method: 'DELETE' })
    if (!res.ok) {
      const j = (await res.json()) as { message?: string }
      setError(j.message ?? '取消失败')
      return
    }
    setOkMsg('已取消')
    await load(date, roomId)
  }

  return (
    <main className="wrap">
      <h1>会议室预订台</h1>

      <section className="panel">
        <div className="stats">
          <span>
            当日预订数 <b data-testid="stats-count">{stats.bookings}</b>
          </span>
          <span>
            当日时长（分钟） <b data-testid="stats-minutes">{stats.minutes}</b>
          </span>
          <span>
            当日收入(USD) <b data-testid="stats-revenue">{money(stats.revenue_cents)}</b>
          </span>
        </div>
      </section>

      <form className="panel form" onSubmit={submit}>
        <label>
          日期
          <input
            data-testid="date-input"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label>
          会议室
          <select
            data-testid="room-select"
            value={roomId}
            onChange={(e) => setRoomId(Number(e.target.value))}
          >
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}（{r.floor} 层 · {r.capacity} 人 · {money(r.hourly_rate_cents)}/时）
              </option>
            ))}
          </select>
        </label>
        <label>
          开始
          <input
            data-testid="start-input"
            type="text"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          结束
          <input
            data-testid="end-input"
            type="text"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
        <label>
          标题
          <input
            data-testid="title-input"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          预订人
          <input
            data-testid="booker-input"
            type="text"
            value={booker}
            onChange={(e) => setBooker(e.target.value)}
          />
        </label>
        <button data-testid="submit-btn" type="submit" disabled={submitting}>
          提交预订
        </button>
      </form>

      {error ? (
        <p className="error" data-testid="error">
          {error}
        </p>
      ) : null}
      {okMsg ? (
        <p className="ok" data-testid="ok">
          {okMsg}
        </p>
      ) : null}

      <section className="panel">
        <h2>
          当日预订（共 <b data-testid="list-total">{total}</b> 条）
        </h2>
        <ul className="list">
          {bookings.map((b) => (
            <li key={b.id} data-testid={`booking-row-${b.id}`} className={b.status}>
              <span className="time">
                {b.start}–{b.end}
              </span>
              <span className="title">{b.title}</span>
              <span className="booker">{b.booker}</span>
              <span className="amount">
                USD <span data-testid={`amount-${b.id}`}>{money(b.fee_cents)}</span>
              </span>
              <span className="status" data-testid={`status-${b.id}`}>
                {b.status === 'cancelled' ? '已取消' : '已预订'}
              </span>
              {b.status === 'booked' ? (
                <button
                  data-testid={`cancel-${b.id}`}
                  type="button"
                  onClick={() => void cancel(b.id)}
                >
                  取消
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
