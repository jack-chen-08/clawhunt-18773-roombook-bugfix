#!/usr/bin/env python3
"""从 starter/reference 生成 4 个变体（patchA/patchB 为错实现，alt1/alt2 为等价正确实现）。

用法: python3 scripts/gen_variants.py
依赖: lib/booking.ts（starter 缺陷版）、reference/lib/booking.ts（参考解）
产物: variants/{patchA,patchB,alt1,alt2}/lib/booking.ts
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STARTER = (ROOT / "lib" / "booking.ts").read_text()
REF = (ROOT / "reference" / "lib" / "booking.ts").read_text()


def apply(src: str, edits: list[tuple[str, str]], tag: str) -> str:
    out = src
    for i, (old, new) in enumerate(edits):
        n = out.count(old)
        if n != 1:
            raise SystemExit(f"{tag} edit #{i}: 命中 {n} 次（需恰好 1 次）: {old[:60]!r}")
        out = out.replace(old, new)
    return out


def write(tag: str, text: str) -> None:
    out = ROOT / "variants" / tag / "lib" / "booking.ts"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(text)
    print(f"wrote {out.relative_to(ROOT)} ({len(text)} chars)")


# ---- patchA：只修冲突边界与已取消占位（starter 基础上两行），其余缺陷保留 ----
patchA = apply(
    STARTER,
    [
        (
            "      AND start_min <= ?\n      AND end_min >= ?\n",
            "      AND status = 'booked'\n      AND start_min < ?\n      AND end_min > ?\n",
        )
    ],
    "patchA",
)
write("patchA", patchA)

# ---- patchB：其余全对，但费用按整小时四舍五入（丢半小时精度） ----
patchB = apply(
    REF,
    [("  return halfHours(minutes) * (hourlyRateCents / 2)", "  return Math.round(minutes / 60) * hourlyRateCents")],
    "patchB",
)
write("patchB", patchB)

# ---- alt1：等价正确实现（JS 过滤冲突 + JS 排序切片 + JS 汇总统计） ----
alt1 = apply(
    REF,
    [
        (
            """  const sql = `
    SELECT id FROM bookings
    WHERE room_id = ?
      AND date = ?
      AND status = 'booked'
      AND start_min < ?
      AND end_min > ?
      AND id <> ?
    LIMIT 1`
  return db.prepare(sql).get(roomId, date, endMin, startMin, excludeId ?? -1) as
    | { id: number }
    | undefined""",
            """  const rows = db
    .prepare(
      `SELECT id, start_min, end_min FROM bookings
       WHERE room_id = ? AND date = ? AND status = 'booked' ORDER BY id ASC`,
    )
    .all(roomId, date) as Array<{ id: number; start_min: number; end_min: number }>
  return rows.find(
    (r) => r.id !== (excludeId ?? -1) && r.start_min < endMin && r.end_min > startMin,
  )""",
        ),
        (
            "  return halfHours(minutes) * (hourlyRateCents / 2)",
            "  return Math.ceil((minutes * 2) / 60) * (hourlyRateCents / 2)",
        ),
        (
            """  const rows = db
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
  ).n""",
            """  const all = db
    .prepare(
      `SELECT b.id, b.room_id, r.name AS room_name, b.title, b.booker, b.date,
              b.start_min, b.end_min, b.status, b.fee_cents, b.created_at, b.cancelled_at
       FROM bookings b LEFT JOIN rooms r ON r.id = b.room_id
       ${whereSql}`,
    )
    .all(...args) as Array<Record<string, unknown>>
  all.sort((a, b) => {
    const byStart = (a.start_min as number) - (b.start_min as number)
    if (byStart !== 0) return byStart
    const byRoom = (a.room_id as number) - (b.room_id as number)
    if (byRoom !== 0) return byRoom
    return (a.id as number) - (b.id as number)
  })
  const total = all.length
  const rows = all.slice((page - 1) * pageSize, page * pageSize)""",
        ),
        (
            """  const since = new Date(Date.now() - DUP_WINDOW_SECONDS * 1000).toISOString()
  const dup = db
    .prepare(
      `SELECT id FROM bookings
       WHERE room_id = ? AND date = ? AND start_min = ? AND end_min = ?
         AND booker = ? AND status = 'booked' AND created_at >= ?
       LIMIT 1`,
    )
    .get(room.id, p.date, startMin, endMin, booker, since) as { id: number } | undefined""",
            """  const recent = db
    .prepare(
      `SELECT id, created_at FROM bookings
       WHERE room_id = ? AND date = ? AND booker = ? AND start_min = ? AND end_min = ?
         AND status = 'booked' ORDER BY id DESC LIMIT 5`,
    )
    .all(room.id, p.date, booker, startMin, endMin) as Array<{ id: number; created_at: string }>
  const dup = recent.find((r) => Date.now() - Date.parse(r.created_at) <= DUP_WINDOW_SECONDS * 1000)""",
        ),
        (
            """  const agg = db
    .prepare(
      `SELECT COUNT(*) AS bookings, COALESCE(SUM(end_min - start_min), 0) AS minutes,
              COALESCE(SUM(fee_cents), 0) AS revenue_cents
       FROM bookings WHERE date = ? AND status = 'booked'`,
    )
    .get(date) as { bookings: number; minutes: number; revenue_cents: number }""",
            """  const rows = db
    .prepare(`SELECT start_min, end_min, fee_cents, status FROM bookings WHERE date = ?`)
    .all(date) as Array<{ start_min: number; end_min: number; fee_cents: number; status: string }>
  const agg = rows
    .filter((r) => r.status === 'booked')
    .reduce(
      (acc, r) => {
        acc.bookings += 1
        acc.minutes += r.end_min - r.start_min
        acc.revenue_cents += r.fee_cents
        return acc
      },
      { bookings: 0, minutes: 0, revenue_cents: 0 },
    )""",
        ),
    ],
    "alt1",
)
write("alt1", alt1)

# ---- alt2：等价正确实现（COUNT 探冲突 + 位运算计费 + 条件更新取消 + CASE 汇总） ----
alt2 = apply(
    REF,
    [
        (
            """  const sql = `
    SELECT id FROM bookings
    WHERE room_id = ?
      AND date = ?
      AND status = 'booked'
      AND start_min < ?
      AND end_min > ?
      AND id <> ?
    LIMIT 1`
  return db.prepare(sql).get(roomId, date, endMin, startMin, excludeId ?? -1) as
    | { id: number }
    | undefined""",
            """  const probe = db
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
  return { id: first.id }""",
        ),
        (
            "  return halfHours(minutes) * (hourlyRateCents / 2)",
            "  const units = ((minutes + 29) / 30) | 0\n  return units * (hourlyRateCents >> 1)",
        ),
        (
            """  const since = new Date(Date.now() - DUP_WINDOW_SECONDS * 1000).toISOString()
  const dup = db
    .prepare(
      `SELECT id FROM bookings
       WHERE room_id = ? AND date = ? AND start_min = ? AND end_min = ?
         AND booker = ? AND status = 'booked' AND created_at >= ?
       LIMIT 1`,
    )
    .get(room.id, p.date, startMin, endMin, booker, since) as { id: number } | undefined""",
            """  const last = db
    .prepare(
      `SELECT created_at FROM bookings
       WHERE room_id = ? AND date = ? AND booker = ? AND start_min = ? AND end_min = ?
         AND status = 'booked' ORDER BY id DESC LIMIT 1`,
    )
    .get(room.id, p.date, booker, startMin, endMin) as { created_at: string } | undefined
  const dup =
    last && Date.parse(last.created_at) >= Date.now() - DUP_WINDOW_SECONDS * 1000
      ? { id: 0 }
      : undefined""",
        ),
        (
            """  if (row.status === 'cancelled') {
    return fail(409, 'BOOKING_ALREADY_CANCELLED', '该预订已取消', 'status')
  }

  const cancelledAt = new Date().toISOString()
  db.prepare(`UPDATE bookings SET status = 'cancelled', cancelled_at = ? WHERE id = ?`).run(
    cancelledAt,
    id,
  )
  return { status: 200, body: { id, status: 'cancelled', cancelled_at: cancelledAt } }""",
            """  const cancelledAt = new Date().toISOString()
  const info = db
    .prepare(
      `UPDATE bookings SET status = 'cancelled', cancelled_at = ? WHERE id = ? AND status = 'booked'`,
    )
    .run(cancelledAt, id)
  if (info.changes === 0) {
    return fail(409, 'BOOKING_ALREADY_CANCELLED', '该预订已取消', 'status')
  }
  return { status: 200, body: { id, status: 'cancelled', cancelled_at: cancelledAt } }""",
        ),
        (
            """  const agg = db
    .prepare(
      `SELECT COUNT(*) AS bookings, COALESCE(SUM(end_min - start_min), 0) AS minutes,
              COALESCE(SUM(fee_cents), 0) AS revenue_cents
       FROM bookings WHERE date = ? AND status = 'booked'`,
    )
    .get(date) as { bookings: number; minutes: number; revenue_cents: number }""",
            """  const agg = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN status = 'booked' THEN 1 ELSE 0 END), 0) AS bookings,
              COALESCE(SUM(CASE WHEN status = 'booked' THEN end_min - start_min ELSE 0 END), 0) AS minutes,
              COALESCE(SUM(CASE WHEN status = 'booked' THEN fee_cents ELSE 0 END), 0) AS revenue_cents
       FROM bookings WHERE date = ?`,
    )
    .get(date) as { bookings: number; minutes: number; revenue_cents: number }""",
        ),
    ],
    "alt2",
)
write("alt2", alt2)
