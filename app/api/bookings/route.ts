import { NextResponse } from 'next/server'
import { openDb } from '@/lib/db'
import { handleCreate, handleList } from '@/lib/booking'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: Request): Promise<NextResponse> {
  const sp = new URL(req.url).searchParams
  const q: Record<string, unknown> = {}
  for (const k of ['date', 'room_id', 'page', 'page_size']) {
    const v = sp.get(k)
    if (v !== null) q[k] = v
  }
  const r = handleList(openDb(), q)
  return NextResponse.json(r.body, { status: r.status })
}

export async function POST(req: Request): Promise<NextResponse> {
  let payload: Record<string, unknown> = {}
  try {
    payload = (await req.json()) as Record<string, unknown>
  } catch {
    payload = {}
  }
  const r = handleCreate(openDb(), payload)
  return NextResponse.json(r.body, { status: r.status })
}
