import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, requireRole, err } from '@/lib/api'
import { adminClient } from '@/lib/supabase/admin'
import { minutesBetween } from '@/lib/utils'
import type { AttendanceStatus } from '@/types'

// POST /api/attendance/override
// Body: { userId, date, newStatus, checkIn?, checkOut?, reason }
export async function POST(req: NextRequest) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile } = auth

  const denied = requireRole(profile, ['Admin', 'Assistant'])
  if (denied) return denied

  const body = await req.json() as {
    userId: string; date: string; newStatus: AttendanceStatus
    checkIn?: string; checkOut?: string; reason?: string
  }

  // Assistants can only override Employee/Intern
  if (profile.role === 'Assistant') {
    const { data: target } = await adminClient.from('profiles').select('role').eq('id', body.userId).single()
    if (!target) return err('User not found')
    if (!['Employee', 'Intern'].includes(target.role)) return err('Assistants cannot override Admin or Assistant attendance.')
  }

  // Fetch or create the attendance record
  const { data: existing } = await adminClient
    .from('attendance')
    .select('id,check_in,check_out,verification_method')
    .eq('user_id', body.userId)
    .eq('date', body.date)
    .maybeSingle()

  // Block Half Day (Site) if already a site check-in
  if (body.newStatus === 'Half Day (Site)' && existing?.verification_method === 'site') {
    return err('Cannot apply Half Day (Site): employee already has a full site check-in that day.')
  }

  const checkIn = body.checkIn ?? existing?.check_in ?? null
  const checkOut = body.checkOut ?? existing?.check_out ?? null
  const durationMins = (checkIn && checkOut) ? Math.max(0, minutesBetween(checkIn, checkOut)) : null

  let attendanceId: string
  if (existing) {
    await adminClient.from('attendance').update({
      status: body.newStatus, check_in: checkIn, check_out: checkOut, duration_mins: durationMins,
      verification_method: 'manual',
    }).eq('id', existing.id)
    attendanceId = existing.id
  } else {
    const { data: created } = await adminClient.from('attendance').insert({
      user_id: body.userId, date: body.date, status: body.newStatus,
      check_in: checkIn, check_out: checkOut, duration_mins: durationMins,
      verification_method: 'manual',
    }).select('id').single()
    attendanceId = created!.id
  }

  await adminClient.from('attendance_overrides').insert({
    attendance_id: attendanceId, user_id: body.userId,
    overridden_by: profile.id, new_status: body.newStatus,
    check_in: checkIn, check_out: checkOut, reason: body.reason ?? null,
  })

  await adminClient.from('notifications').insert({
    user_id: body.userId, type: 'attendance',
    title: 'Attendance Override',
    message: `Your attendance for ${body.date} was updated to "${body.newStatus}" by ${profile.name}. Reason: ${body.reason ?? 'N/A'}`,
  })

  await adminClient.from('activity_logs').insert({
    user_id: profile.id, action: 'ATTENDANCE_OVERRIDE', entity: 'attendance',
    entity_id: attendanceId,
    data: { userId: body.userId, newStatus: body.newStatus, date: body.date, reason: body.reason },
  })

  return NextResponse.json({ message: 'Attendance overridden.' })
}
