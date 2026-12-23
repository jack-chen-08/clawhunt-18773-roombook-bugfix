import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { closeDb, openDb } from '@/lib/db'
import {
  handleCancel,
  handleCreate,
  handleHealth,
  handleList,
  handleRooms,
  handleStats,
} from '@/lib/booking'

export { openDb, closeDb }

/** 每个用例一份全新库：关闭缓存连接 + 指向 mkdtemp 下的新文件，首次 openDb 自动建表并写入种子。 */
export function freshDb(): string {
  closeDb()
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roombook-'))
  const p = path.join(dir, 'test.db')
  process.env.DB_PATH = p
  return p
}

export function db() {
  return openDb()
}

export { handleCancel, handleCreate, handleHealth, handleList, handleRooms, handleStats }

export type Booking = {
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

export function post(payload: Record<string, unknown>) {
  return handleCreate(db(), payload)
}

export function list(query: Record<string, unknown>) {
  return handleList(db(), query)
}
