import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, err } from '@/lib/api'
import { adminClient } from '@/lib/supabase/admin'

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile } = auth

  const { data: schedule } = await adminClient.from('schedules').select('created_by').eq('id', id).single()
  if (!schedule) return err('Not found', 404)

  if (schedule.created_by !== profile.id && !['Admin', 'Assistant'].includes(profile.role)) {
    return err('Forbidden', 403)
  }

  await adminClient.from('schedules').delete().eq('id', id)
  return NextResponse.json({ message: 'Schedule deleted.' })
}
