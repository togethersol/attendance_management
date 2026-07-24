'use client'
import { useEffect, useState } from 'react'
import type { DashboardStats, Attendance } from '@/types'
import { createClient } from '@/lib/supabase/client'

function KPI({ label, value, sub, color = 'text-deep-emerald' }: { label: string; value: string | number; sub?: string; color?: string }) {
  return (
    <div className="card p-5">
      <p className="text-xs font-bold text-outline uppercase tracking-wider mb-1">{label}</p>
      <p className={`text-3xl font-black font-geist ${color}`}>{value}</p>
      {sub && <p className="text-xs text-outline mt-0.5">{sub}</p>}
    </div>
  )
}

function AttBadge({ status }: { status: string }) {
  const cls = status?.startsWith('Present') ? (status.includes('Late') ? 'badge-late' : 'badge-present')
    : status === 'On Leave' ? 'badge-leave'
    : status?.includes('Site') ? 'badge-site'
    : 'badge-absent'
  return <span className={`badge ${cls}`}>{status ?? 'No record'}</span>
}

export default function DashboardPage() {
  const [stats, setStats] = useState<Partial<DashboardStats> | null>(null)
  const [profile, setProfile] = useState<{ name: string; role: string; leave_balance: number } | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return
      supabase.from('profiles').select('name,role,leave_balance').eq('id', user.id).single()
        .then(({ data }) => setProfile(data))
    })

    fetch('/api/dashboard').then(r => r.json()).then(data => {
      setStats(data)
      setLoading(false)
    })
  }, [])

  const isPriv = profile && ['Admin', 'Assistant'].includes(profile.role)

  if (loading) return (
    <div className="p-10 flex items-center justify-center h-64">
      <span className="material-symbols-outlined animate-spin text-deep-emerald text-4xl">progress_activity</span>
    </div>
  )

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-4xl font-black font-geist text-deep-emerald">
          {isPriv ? 'Dashboard' : 'My Dashboard'}
        </h1>
        <p className="text-on-surface-variant mt-1">
          {new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
        </p>
      </div>

      {isPriv ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
            <KPI label="Total Staff" value={stats?.totalStaff ?? '--'} />
            <KPI label="Active Today" value={stats?.activeToday ?? '--'} color="text-secondary" />
            <KPI label="Late Today" value={stats?.lateToday ?? '--'} color="text-amber-600" />
            <KPI label="On Leave" value={stats?.onLeaveToday ?? '--'} color="text-blue-600" />
            <KPI label="Absent" value={stats?.absentToday ?? '--'} color="text-error" />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <KPI label="Pending Leaves" value={stats?.pendingLeaves ?? '--'} color="text-amber-600" sub="awaiting approval" />
            <KPI label="To Do" value={stats?.taskStats?.todo ?? '--'} />
            <KPI label="In Progress" value={stats?.taskStats?.inprogress ?? '--'} color="text-blue-600" />
            <KPI label="In Review" value={stats?.taskStats?.review ?? '--'} color="text-purple-600" />
            <KPI label="Done" value={stats?.taskStats?.done ?? '--'} color="text-secondary" />
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <div className="card p-5 col-span-2 lg:col-span-1">
              <p className="text-xs font-bold text-outline uppercase tracking-wider mb-2">Today's Status</p>
              <AttBadge status={(stats?.myTodayAttendance as Attendance | null)?.status ?? 'Absent'} />
              {(stats?.myTodayAttendance as Attendance | null)?.check_in && (
                <p className="text-xs text-outline mt-2">In: {(stats?.myTodayAttendance as Attendance).check_in}</p>
              )}
            </div>
            <KPI label="Leave Balance" value={`${stats?.myLeaveBalance ?? profile?.leave_balance ?? 0} days`} color="text-blue-600" />
            <KPI label="My Tasks" value={(stats?.taskStats?.todo ?? 0) + (stats?.taskStats?.inprogress ?? 0)} sub="active" />
            <KPI label="Completed" value={stats?.taskStats?.done ?? 0} color="text-secondary" />
          </div>

          {!(stats?.myTodayAttendance as Attendance | null)?.check_in && (
            <div className="card p-6 border-l-4 border-amber-400">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-amber-500 text-2xl">schedule</span>
                <div>
                  <p className="font-semibold text-on-surface">Not checked in yet</p>
                  <p className="text-sm text-outline">Go to Attendance to check in.</p>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
