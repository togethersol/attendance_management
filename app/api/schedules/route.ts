import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, requireRole, err } from '@/lib/api'
import { adminClient } from '@/lib/supabase/admin'

// GET /api/schedules?start=YYYY-MM-DD&end=YYYY-MM-DD
// Employees/Interns: only their own schedules (assignee_ids contains their id)
// Admin/Assistant: all schedules
export async function GET(req: NextRequest) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile, supabase } = auth

  const start = req.nextUrl.searchParams.get('start') ?? new Date().toLocaleDateString('en-CA')
  const end = req.nextUrl.searchParams.get('end') ?? new Date().toLocaleDateString('en-CA')

  let query = supabase
    .from('schedules')
    .select('*, creator:profiles!schedules_created_by_fkey(id,name,role)')
    .gte('date', start)
    .order('date').order('start_time')

  // end_date may extend beyond filter end, so use: date <= end OR end_date >= start
  // Simple approach: fetch from start, filter end_date server-side (small dataset)
  query = query.lte('date', end)

  const { data, error } = await query
  if (error) return err(error.message)

  // Filter by assignee for Employee/Intern
  let filtered = data ?? []
  if (!['Admin', 'Assistant'].includes(profile.role)) {
    filtered = filtered.filter(s => s.assignee_ids?.includes(profile.id) || s.created_by === profile.id)
  }

  // Enrich with assignee names
  const assigneeIds = [...new Set(filtered.flatMap(s => s.assignee_ids ?? []))]
  let assigneeMap: Record<string, { name: string; role: string }> = {}
  if (assigneeIds.length) {
    const { data: people } = await adminClient.from('profiles').select('id,name,role').in('id', assigneeIds)
    assigneeMap = Object.fromEntries((people ?? []).map(p => [p.id, p]))
  }

  const enriched = filtered.map(s => ({
    ...s,
    assignees: (s.assignee_ids ?? []).map((id: string) => assigneeMap[id]).filter(Boolean),
  }))

  return NextResponse.json({ schedules: enriched })
}

// POST /api/schedules — create schedule
// Admin/Assistant can assign to anyone; Employee/Intern can only create for themselves
export async function POST(req: NextRequest) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile } = auth

  const body = await req.json() as {
    title: string; type: string; date: string; endDate?: string
    startTime?: string; endTime?: string; assigneeIds?: string[]
    location?: string; notes?: string
  }

  if (!body.title || !body.type || !body.date) return err('title, type, and date are required.')

  const isPriv = ['Admin', 'Assistant'].includes(profile.role)

  // Employees/Interns can only create personal schedules for themselves
  const assigneeIds = isPriv
    ? (body.assigneeIds ?? [profile.id])
    : [profile.id]

  // Validate that non-privileged users aren't trying to assign to others
  if (!isPriv && body.assigneeIds?.some((id: string) => id !== profile.id)) {
    return err('Employees can only create schedules for themselves.')
  }

  const { data, error } = await adminClient.from('schedules').insert({
    created_by: profile.id, title: body.title, type: body.type,
    date: body.date, end_date: body.endDate ?? body.date,
    start_time: body.startTime ?? null, end_time: body.endTime ?? null,
    assignee_ids: assigneeIds, location: body.location ?? null, notes: body.notes ?? null,
  }).select().single()

  if (error) return err(error.message)

  // Notify assignees (except creator)
  const toNotify = assigneeIds.filter((id: string) => id !== profile.id)
  if (toNotify.length) {
    await adminClient.from('notifications').insert(
      toNotify.map((uid: string) => ({
        user_id: uid, type: 'schedule', link: '/schedules',
        title: 'New Schedule Assigned',
        message: `${profile.name} added you to: "${body.title}" on ${body.date}`,
      }))
    )
  }

  return NextResponse.json({ schedule: data }, { status: 201 })
}
