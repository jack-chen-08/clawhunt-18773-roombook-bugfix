import { NextResponse } from 'next/server'
import { openDb } from '@/lib/db'
import { handleRooms } from '@/lib/booking'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(): Promise<NextResponse> {
  const r = handleRooms(openDb())
  return NextResponse.json(r.body, { status: r.status })
}
