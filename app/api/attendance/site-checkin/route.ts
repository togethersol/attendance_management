import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, err } from '@/lib/api'
import { adminClient } from '@/lib/supabase/admin'
import { formatTime, today } from '@/lib/utils'

// POST /api/attendance/site-checkin
// Interns are blocked; use override for interns instead
export async function POST(req: NextRequest) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile } = auth

  if (profile.role === 'Intern') {
    return err('Interns cannot do site check-in. Contact your admin to override attendance if needed.')
  }

  const { data: existing } = await adminClient
    .from('attendance')
    .select('id,check_in')
    .eq('user_id', profile.id)
    .eq('date', today())
    .maybeSingle()

  if (existing?.check_in) return err(`Already checked in today at ${existing.check_in}`)

  const checkIn = formatTime(new Date())

  const upsertData = {
    user_id: profile.id, date: today(), check_in: checkIn,
    check_out: null, duration_mins: null,
    status: 'Present (Site)', verification_method: 'site', location: null,
  }

  const { data, error } = existing
    ? await adminClient.from('attendance').update(upsertData).eq('id', existing.id).select().single()
    : await adminClient.from('attendance').insert(upsertData).select().single()

  if (error) return err(error.message)

  await adminClient.from('activity_logs').insert({
    user_id: profile.id, action: 'SITE_CHECK_IN', entity: 'attendance', entity_id: data.id,
    data: { checkIn, status: 'Present (Site)' },
  })

  return NextResponse.json({ record: data })
}
