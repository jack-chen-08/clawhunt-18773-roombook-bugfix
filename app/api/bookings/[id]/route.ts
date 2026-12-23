import { NextResponse } from 'next/server'
import { openDb } from '@/lib/db'
import { handleCancel } from '@/lib/booking'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function DELETE(
  _req: Request,
  ctx: { params: { id: string } },
): Promise<NextResponse> {
  const r = handleCancel(openDb(), ctx.params.id)
  return NextResponse.json(r.body, { status: r.status })
}
