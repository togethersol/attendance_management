import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, err } from '@/lib/api'
import { adminClient } from '@/lib/supabase/admin'
import { today } from '@/lib/utils'
import type { DashboardStats } from '@/types'

export async function GET(req: NextRequest) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile } = auth

  const todayStr = today()
  const isPriv = ['Admin', 'Assistant'].includes(profile.role)

  if (!isPriv) {
    // Employee/Intern: personal stats only
    const [attRes, tasksRes] = await Promise.all([
      adminClient.from('attendance').select('*').eq('user_id', profile.id).eq('date', todayStr).maybeSingle(),
      adminClient.from('tasks').select('status').contains('assignee_ids', [profile.id]),
    ])
    const taskStats = { todo: 0, inprogress: 0, review: 0, done: 0 }
    for (const t of tasksRes.data ?? []) {
      taskStats[t.status as keyof typeof taskStats]++
    }
    return NextResponse.json({
      myTodayAttendance: attRes.data,
      myLeaveBalance: profile.leave_balance,
      taskStats,
    } satisfies Partial<DashboardStats>)
  }

  // Admin/Assistant: org-wide stats (filtered to dept for Assistants)
  let profileQuery = adminClient.from('profiles').select('id,role,department').eq('status', 'active')
  if (profile.role === 'Assistant' && profile.department) {
    profileQuery = profileQuery.in('role', ['Employee', 'Intern']).eq('department', profile.department)
  }

  const [profilesRes, attRes, leavesRes, tasksRes] = await Promise.all([
    profileQuery,
    adminClient.from('attendance').select('user_id,status').eq('date', todayStr),
    adminClient.from('leave_requests').select('id').eq('status', 'pending'),
    adminClient.from('tasks').select('status'),
  ])

  const allProfiles = profilesRes.data ?? []
  const myIds = new Set(allProfiles.map(p => p.id))
  const todayAtt = (attRes.data ?? []).filter(a => myIds.has(a.user_id))

  const activeToday = todayAtt.filter(a => a.status.startsWith('Present')).length
  const lateToday = todayAtt.filter(a => a.status === 'Present-Late').length
  const onLeaveToday = todayAtt.filter(a => a.status === 'On Leave').length
  const absentToday = allProfiles.length - activeToday - onLeaveToday

  const taskStats = { todo: 0, inprogress: 0, review: 0, done: 0 }
  for (const t of tasksRes.data ?? []) taskStats[t.status as keyof typeof taskStats]++

  return NextResponse.json({
    totalStaff: allProfiles.length,
    activeToday,
    lateToday,
    onLeaveToday,
    absentToday: Math.max(0, absentToday),
    pendingLeaves: leavesRes.data?.length ?? 0,
    taskStats,
  } satisfies Partial<DashboardStats>)
}
