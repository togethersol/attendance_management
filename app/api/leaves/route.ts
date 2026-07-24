import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, requireRole, err } from '@/lib/api'
import { adminClient } from '@/lib/supabase/admin'
import { CONFIG } from '@/lib/config'
import { workingDaysBetween, datesOverlap } from '@/lib/utils'
import { sendEmail, leaveRequestEmail } from '@/lib/email'
import type { LeaveType } from '@/types'

// GET /api/leaves — own for employee/intern, all for admin/assistant
export async function GET(req: NextRequest) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile, supabase } = auth

  const isPriv = ['Admin', 'Assistant'].includes(profile.role)

  let query = supabase
    .from('leave_requests')
    .select('*, profiles!leave_requests_user_id_fkey(id,name,role,department), approver:profiles!leave_requests_approved_by_fkey(name)')
    .order('created_at', { ascending: false })

  if (!isPriv) {
    query = query.eq('user_id', profile.id)
  } else if (profile.role === 'Assistant') {
    // Assistants see Employee and Intern leaves only (their department)
    const { data: empIds } = await adminClient
      .from('profiles')
      .select('id')
      .in('role', ['Employee', 'Intern'])
      .eq('department', profile.department)
      .eq('status', 'active')
    const ids = empIds?.map(e => e.id) ?? []
    if (ids.length) query = query.in('user_id', ids)
  }

  const status = req.nextUrl.searchParams.get('status')
  if (status) query = query.eq('status', status)

  const { data, error } = await query
  if (error) return err(error.message)

  // For own user, also return balance
  const balance = !isPriv ? profile.leave_balance : undefined
  return NextResponse.json({ leaves: data, balance })
}

// POST /api/leaves — submit a leave request
export async function POST(req: NextRequest) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile } = auth

  const body = await req.json() as { type: LeaveType; startDate: string; endDate: string; reason?: string }

  if (!body.type || !body.startDate || !body.endDate) return err('type, startDate, endDate required.')

  const days = workingDaysBetween(body.startDate, body.endDate)
  if (days <= 0) return err('Invalid date range or no working days selected.')

  // Balance check for paid leaves
  if ((CONFIG.PAID_LEAVE_TYPES as readonly string[]).includes(body.type)) {
    if (profile.leave_balance < days) {
      return err(`Insufficient leave balance. Available: ${profile.leave_balance} days, Requested: ${days} days.`)
    }
  }

  // Overlap check (exclude rejected)
  const { data: existing } = await adminClient
    .from('leave_requests')
    .select('start_date,end_date,status')
    .eq('user_id', profile.id)
    .neq('status', 'rejected')

  const hasOverlap = existing?.some(l => datesOverlap(l.start_date, l.end_date, body.startDate, body.endDate))
  if (hasOverlap) return err('You already have a leave request overlapping these dates.')

  const { data, error } = await adminClient.from('leave_requests').insert({
    user_id: profile.id, type: body.type,
    start_date: body.startDate, end_date: body.endDate, days,
    reason: body.reason ?? null, status: 'pending',
  }).select().single()

  if (error) return err(error.message)

  // Notify approvers
  const approverRoles = profile.role === 'Assistant' ? ['Admin'] : ['Admin', 'Assistant']
  const { data: approvers } = await adminClient
    .from('profiles').select('id,email,name').in('role', approverRoles).eq('status', 'active')

  const dateRange = `${body.startDate} to ${body.endDate}`
  for (const a of approvers ?? []) {
    await adminClient.from('notifications').insert({
      user_id: a.id, type: 'leave', link: '/leaves',
      title: 'New Leave Request',
      message: `${profile.name} requested ${days} day(s) of ${body.type} (${dateRange})`,
    })
    await sendEmail(a.email, `Leave Request — ${profile.name}`,
      leaveRequestEmail(a.name, profile.name, body.type, days, dateRange))
  }

  await adminClient.from('activity_logs').insert({
    user_id: profile.id, action: 'LEAVE_REQUESTED', entity: 'leave_requests', entity_id: data.id,
    data: { type: body.type, days, startDate: body.startDate },
  })

  return NextResponse.json({ leave: data }, { status: 201 })
}
