import { NextResponse } from 'next/server'
import { openDb } from '@/lib/db'
import { handleStats } from '@/lib/booking'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: Request): Promise<NextResponse> {
  const sp = new URL(req.url).searchParams
  const r = handleStats(openDb(), { date: sp.get('date') ?? '' })
  return NextResponse.json(r.body, { status: r.status })
}
