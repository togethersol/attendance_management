'use client'
import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { CONFIG } from '@/lib/config'
import { haversineMetres, today, formatDuration } from '@/lib/utils'
import type { Attendance, Profile, AttendanceStatus } from '@/types'

function StatusBadge({ status }: { status: string | null }) {
  if (!status) return <span className="badge badge-absent">Absent</span>
  const cls = status.startsWith('Present') ? (status.includes('Late') ? 'badge-late' : 'badge-present')
    : status === 'On Leave' ? 'badge-leave'
    : status.includes('Site') ? 'badge-site'
    : 'badge-absent'
  return <span className={`badge ${cls}`}>{status}</span>
}

export default function AttendancePage() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [records, setRecords] = useState<Attendance[]>([])
  const [todayRec, setTodayRec] = useState<Attendance | null>(null)
  const [users, setUsers] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)
  const [toast, setToast] = useState('')
  const [showOverride, setShowOverride] = useState(false)
  const [overrideForm, setOverrideForm] = useState({ userId: '', date: today(), newStatus: 'Present' as AttendanceStatus, checkIn: '', checkOut: '', reason: '' })
  const [dateRange, setDateRange] = useState({ start: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toLocaleDateString('en-CA'), end: today() })

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3000) }
  const isPriv = profile && ['Admin', 'Assistant'].includes(profile.role)

  const loadProfile = useCallback(async () => {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single()
    setProfile(data as Profile)
  }, [])

  const loadData = useCallback(async () => {
    setLoading(true)
    const res = await fetch(`/api/attendance?start=${dateRange.start}&end=${dateRange.end}`)
    const data = await res.json()
    setRecords(data.records ?? [])
    setTodayRec(data.today ?? null)
    setLoading(false)
  }, [dateRange])

  useEffect(() => { loadProfile() }, [loadProfile])
  useEffect(() => { if (profile) loadData() }, [profile, loadData])

  useEffect(() => {
    if (isPriv) {
      fetch('/api/users').then(r => r.json()).then(d => setUsers(d.users ?? []))
    }
  }, [isPriv])

  async function getLocation(): Promise<{ lat: number; lng: number } | null> {
    if (CONFIG.OFFICE_RADIUS === 0) return null
    return new Promise(resolve => {
      navigator.geolocation.getCurrentPosition(
        pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => resolve(null)
      )
    })
  }

  async function handleCheckIn() {
    setActionLoading(true)
    try {
      const location = await getLocation()
      if (CONFIG.OFFICE_RADIUS > 0 && !location) { showToast('Could not get location. Enable GPS.'); return }
      if (location) {
        const dist = haversineMetres(location.lat, location.lng, CONFIG.OFFICE_LAT, CONFIG.OFFICE_LNG)
        if (dist > CONFIG.OFFICE_RADIUS) { showToast(`Too far from office (${Math.round(dist)}m). Must be within ${CONFIG.OFFICE_RADIUS}m.`); return }
      }
      const res = await fetch('/api/attendance', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ location }) })
      const data = await res.json()
      if (!res.ok) showToast(data.error)
      else { showToast('Checked in!'); loadData() }
    } finally { setActionLoading(false) }
  }

  async function handleCheckOut() {
    setActionLoading(true)
    const res = await fetch('/api/attendance', { method: 'PUT' })
    const data = await res.json()
    setActionLoading(false)
    if (!res.ok) showToast(data.error)
    else { showToast('Checked out!'); loadData() }
  }

  async function handleSiteCheckIn() {
    setActionLoading(true)
    const res = await fetch('/api/attendance/site-checkin', { method: 'POST' })
    const data = await res.json()
    setActionLoading(false)
    if (!res.ok) showToast(data.error)
    else { showToast('Site check-in recorded!'); loadData() }
  }

  async function submitOverride(e: React.FormEvent) {
    e.preventDefault()
    const res = await fetch('/api/attendance/override', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(overrideForm),
    })
    const data = await res.json()
    if (!res.ok) showToast(data.error)
    else { showToast('Attendance overridden!'); setShowOverride(false); loadData() }
  }

  const canCheckIn = !todayRec?.check_in
  const canCheckOut = !!todayRec?.check_in && !todayRec?.check_out
  const isIntern = profile?.role === 'Intern'

  return (
    <div className="p-8">
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-deep-emerald text-white px-4 py-3 rounded-xl shadow-lg text-sm font-medium">
          {toast}
        </div>
      )}

      <div className="flex justify-between items-end mb-8">
        <div>
          <h1 className="text-4xl font-black font-geist text-deep-emerald">Attendance</h1>
          <p className="text-on-surface-variant mt-1">Track your daily attendance</p>
        </div>
        {isPriv && (
          <button onClick={() => setShowOverride(true)} className="btn-ghost flex items-center gap-2">
            <span className="material-symbols-outlined text-sm">edit_calendar</span>Override
          </button>
        )}
      </div>

      {/* Today's Check-in Panel */}
      <div className="card p-6 mb-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <p className="text-xs font-bold text-outline uppercase tracking-wider mb-2">Today</p>
            <StatusBadge status={todayRec?.status ?? null} />
            <div className="flex gap-4 mt-2 text-sm text-on-surface-variant">
              {todayRec?.check_in && <span><span className="material-symbols-outlined text-sm mr-1">login</span>{todayRec.check_in}</span>}
              {todayRec?.check_out && <span><span className="material-symbols-outlined text-sm mr-1">logout</span>{todayRec.check_out}</span>}
              {todayRec?.duration_mins != null && <span><span className="material-symbols-outlined text-sm mr-1">timer</span>{formatDuration(todayRec.duration_mins)}</span>}
            </div>
          </div>
          <div className="flex gap-3 flex-wrap">
            {canCheckIn && (
              <>
                <button onClick={handleCheckIn} disabled={actionLoading} className="btn-primary flex items-center gap-2">
                  <span className="material-symbols-outlined text-sm">login</span>Check In
                </button>
                {!isIntern && (
                  <button onClick={handleSiteCheckIn} disabled={actionLoading} className="btn-ghost flex items-center gap-2">
                    <span className="material-symbols-outlined text-sm">construction</span>Site Check-In
                  </button>
                )}
              </>
            )}
            {canCheckOut && (
              <button onClick={handleCheckOut} disabled={actionLoading} className="btn-primary flex items-center gap-2">
                <span className="material-symbols-outlined text-sm">logout</span>Check Out
              </button>
            )}
            {todayRec?.check_out && (
              <span className="text-sm text-outline self-center">All done for today ✓</span>
            )}
          </div>
        </div>
      </div>

      {/* Date filter */}
      <div className="card p-4 mb-4 flex gap-3 flex-wrap items-center">
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-outline uppercase">From</label>
          <input type="date" className="input !w-auto" value={dateRange.start}
            onChange={e => setDateRange(r => ({ ...r, start: e.target.value }))} />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-outline uppercase">To</label>
          <input type="date" className="input !w-auto" value={dateRange.end}
            onChange={e => setDateRange(r => ({ ...r, end: e.target.value }))} />
        </div>
      </div>

      {/* Records Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-container/50">
              <tr className="text-xs text-outline uppercase tracking-wider">
                <th className="px-5 py-3">Date</th>
                {isPriv && <th className="px-5 py-3">Employee</th>}
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Check In</th>
                <th className="px-5 py-3">Check Out</th>
                <th className="px-5 py-3">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/10">
              {loading ? (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-outline">Loading…</td></tr>
              ) : records.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-outline">No records found.</td></tr>
              ) : records.map(r => (
                <tr key={r.id} className="table-row">
                  <td className="px-5 py-3 font-medium">{r.date}</td>
                  {isPriv && <td className="px-5 py-3">{(r as Attendance & { profiles?: Profile }).profiles?.name ?? '—'}</td>}
                  <td className="px-5 py-3"><StatusBadge status={r.status} /></td>
                  <td className="px-5 py-3">{r.check_in ?? '—'}</td>
                  <td className="px-5 py-3">{r.check_out ?? '—'}</td>
                  <td className="px-5 py-3">{r.duration_mins != null ? formatDuration(r.duration_mins) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Override Modal */}
      {showOverride && isPriv && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="card p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-5">
              <h3 className="text-lg font-bold font-geist">Override Attendance</h3>
              <button onClick={() => setShowOverride(false)} className="text-outline hover:text-on-surface">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={submitOverride} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Employee</label>
                <select className="input" required value={overrideForm.userId}
                  onChange={e => setOverrideForm(f => ({ ...f, userId: e.target.value }))}>
                  <option value="">Select employee…</option>
                  {users.filter(u => profile?.role === 'Admin' || ['Employee', 'Intern'].includes(u.role)).map(u => (
                    <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Date</label>
                <input type="date" className="input" required value={overrideForm.date}
                  onChange={e => setOverrideForm(f => ({ ...f, date: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Status</label>
                <select className="input" value={overrideForm.newStatus}
                  onChange={e => setOverrideForm(f => ({ ...f, newStatus: e.target.value as AttendanceStatus }))}>
                  {['Present', 'Present-Late', 'Present (Site)', 'On Leave', 'Absent', 'Half Day (Site)'].map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-outline uppercase mb-1">Check In (opt)</label>
                  <input type="time" className="input" value={overrideForm.checkIn}
                    onChange={e => setOverrideForm(f => ({ ...f, checkIn: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-outline uppercase mb-1">Check Out (opt)</label>
                  <input type="time" className="input" value={overrideForm.checkOut}
                    onChange={e => setOverrideForm(f => ({ ...f, checkOut: e.target.value }))} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Reason</label>
                <input type="text" className="input" placeholder="Reason for override" value={overrideForm.reason}
                  onChange={e => setOverrideForm(f => ({ ...f, reason: e.target.value }))} />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowOverride(false)} className="btn-ghost flex-1">Cancel</button>
                <button type="submit" className="btn-primary flex-1">Apply Override</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
