import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'
import { SEED_BOOKINGS, SEED_ROOMS } from './seed'

export type DB = Database.Database

const cache = new Map<string, DB>()

export function defaultDbPath(): string {
  return process.env.DB_PATH || path.join(process.cwd(), 'data', 'roombook.db')
}

function migrate(db: DB): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS rooms (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      floor INTEGER NOT NULL,
      capacity INTEGER NOT NULL,
      hourly_rate_cents INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      booker TEXT NOT NULL,
      date TEXT NOT NULL,
      start_min INTEGER NOT NULL,
      end_min INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'booked',
      fee_cents INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      cancelled_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(date);
    CREATE INDEX IF NOT EXISTS idx_bookings_room_date ON bookings(room_id, date);
  `)
}

function seedIfEmpty(db: DB): void {
  const n = (db.prepare('SELECT COUNT(*) AS n FROM rooms').get() as { n: number }).n
  if (n > 0) return
  const insRoom = db.prepare(
    'INSERT INTO rooms (id, name, floor, capacity, hourly_rate_cents) VALUES (?, ?, ?, ?, ?)',
  )
  const insBooking = db.prepare(
    `INSERT INTO bookings (id, room_id, title, booker, date, start_min, end_min, status, fee_cents, created_at, cancelled_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  const tx = db.transaction(() => {
    for (const r of SEED_ROOMS) insRoom.run(r.id, r.name, r.floor, r.capacity, r.hourly_rate_cents)
    for (const b of SEED_BOOKINGS) {
      insBooking.run(
        b.id, b.room_id, b.title, b.booker, b.date, b.start_min, b.end_min,
        b.status, b.fee_cents, b.created_at, b.cancelled_at,
      )
    }
  })
  tx()
}

export function openDb(p?: string): DB {
  const key = p ?? defaultDbPath()
  const hit = cache.get(key)
  if (hit && hit.open) return hit
  if (key !== ':memory:') {
    fs.mkdirSync(path.dirname(key), { recursive: true })
  }
  const db = new Database(key)
  if (key !== ':memory:') db.pragma('journal_mode = WAL')
  migrate(db)
  seedIfEmpty(db)
  cache.set(key, db)
  return db
}

export function closeDb(p?: string): void {
  if (p === undefined) {
    for (const db of cache.values()) db.close()
    cache.clear()
    return
  }
  const hit = cache.get(p)
  if (hit) {
    hit.close()
    cache.delete(p)
  }
}
