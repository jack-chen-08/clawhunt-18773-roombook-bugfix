import { NextResponse } from 'next/server'
import { handleHealth } from '@/lib/booking'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(): Promise<NextResponse> {
  const r = handleHealth()
  return NextResponse.json(r.body, { status: r.status })
}
