'use client'
import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { today, formatDuration } from '@/lib/utils'
import type { Attendance, Profile, AttendanceStatus } from '@/types'

function StatusBadge({ status }: { status: string | null }) {
  if (!status) return <span className="badge badge-absent">Absent</span>
  const cls = status.startsWith('Present') ? (status.includes('Late') ? 'badge-late' : 'badge-present')
    : status === 'On Leave' ? 'badge-leave' : status.includes('Site') ? 'badge-site' : 'badge-absent'
  return <span className={`badge ${cls}`}>{status}</span>
}

export default function InternsPage() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [interns, setInterns] = useState<Profile[]>([])
  const [records, setRecords] = useState<Attendance[]>([])
  const [selectedIntern, setSelectedIntern] = useState<string>('')
  const [todayRec, setTodayRec] = useState<Attendance | null>(null)
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState('')
  const [showOverride, setShowOverride] = useState(false)
  const [overrideForm, setOverrideForm] = useState({ userId: '', date: today(), newStatus: 'Present' as AttendanceStatus, checkIn: '', checkOut: '', reason: '' })
  const [dateRange, setDateRange] = useState({
    start: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toLocaleDateString('en-CA'),
    end: today(),
  })

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3000) }

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return
      supabase.from('profiles').select('*').eq('id', user.id).single().then(({ data }) => setProfile(data as Profile))
    })
  }, [])

  const isPriv = profile && ['Admin', 'Assistant'].includes(profile.role)
  const isIntern = profile?.role === 'Intern'

  const loadInterns = useCallback(async () => {
    const res = await fetch('/api/users')
    const data = await res.json()
    const internList = (data.users ?? []).filter((u: Profile) => u.role === 'Intern')
    setInterns(internList)
    if (!selectedIntern && internList.length) setSelectedIntern(internList[0].id)
  }, [selectedIntern])

  const loadAttendance = useCallback(async (uid: string) => {
    setLoading(true)
    const res = await fetch(`/api/attendance?start=${dateRange.start}&end=${dateRange.end}&userId=${uid}`)
    const data = await res.json()
    setRecords(data.records ?? [])
    setTodayRec(data.today ?? null)
    setLoading(false)
  }, [dateRange])

  // Own intern check-in flow (same as attendance page but no site check-in)
  const [actionLoading, setActionLoading] = useState(false)

  async function handleCheckIn() {
    setActionLoading(true)
    const res = await fetch('/api/attendance', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ location: null }) })
    const data = await res.json()
    setActionLoading(false)
    if (!res.ok) showToast(data.error)
    else { showToast('Checked in!'); if (profile) loadAttendance(profile.id) }
  }

  async function handleCheckOut() {
    setActionLoading(true)
    const res = await fetch('/api/attendance', { method: 'PUT' })
    const data = await res.json()
    setActionLoading(false)
    if (!res.ok) showToast(data.error)
    else { showToast('Checked out!'); if (profile) loadAttendance(profile.id) }
  }

  useEffect(() => {
    if (!profile) return
    if (isIntern) { loadAttendance(profile.id) }
    else if (isPriv) { loadInterns() }
  }, [profile])

  useEffect(() => {
    if (isPriv && selectedIntern) loadAttendance(selectedIntern)
    if (isIntern && profile) loadAttendance(profile.id)
  }, [selectedIntern, dateRange])

  async function submitOverride(e: React.FormEvent) {
    e.preventDefault()
    const res = await fetch('/api/attendance/override', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(overrideForm),
    })
    const data = await res.json()
    if (!res.ok) showToast(data.error)
    else { showToast('Override applied!'); setShowOverride(false); if (selectedIntern) loadAttendance(selectedIntern) }
  }

  const currentIntern = interns.find(i => i.id === selectedIntern)

  return (
    <div className="p-8">
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-deep-emerald text-white px-4 py-3 rounded-xl shadow-lg text-sm font-medium">{toast}</div>
      )}

      <div className="flex justify-between items-end mb-8">
        <div>
          <h1 className="text-4xl font-black font-geist text-deep-emerald">
            {isIntern ? 'My Attendance' : 'Intern Attendance'}
          </h1>
          <p className="text-on-surface-variant mt-1">
            {isIntern ? 'No site check-in available. Contact admin for site overrides.' : 'View and manage intern attendance records.'}
          </p>
        </div>
        {isPriv && (
          <button onClick={() => { setOverrideForm(f => ({ ...f, userId: selectedIntern })); setShowOverride(true) }} className="btn-ghost flex items-center gap-2">
            <span className="material-symbols-outlined text-sm">edit_calendar</span>Override
          </button>
        )}
      </div>

      {/* Intern selector (admin/assistant only) */}
      {isPriv && (
        <div className="card p-4 mb-4 flex items-center gap-3">
          <span className="text-xs font-bold text-outline uppercase">Intern</span>
          <select className="input !w-auto" value={selectedIntern} onChange={e => setSelectedIntern(e.target.value)}>
            {interns.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
          {currentIntern && (
            <span className="text-sm text-outline">{currentIntern.department} · Balance: {currentIntern.leave_balance} days</span>
          )}
        </div>
      )}

      {/* Today panel for own intern */}
      {isIntern && (
        <div className="card p-6 mb-6">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <p className="text-xs font-bold text-outline uppercase mb-2">Today</p>
              <StatusBadge status={todayRec?.status ?? null} />
              <div className="flex gap-4 mt-2 text-sm text-on-surface-variant">
                {todayRec?.check_in && <span>In: {todayRec.check_in}</span>}
                {todayRec?.check_out && <span>Out: {todayRec.check_out}</span>}
              </div>
            </div>
            <div className="flex gap-3">
              {!todayRec?.check_in && (
                <button onClick={handleCheckIn} disabled={actionLoading} className="btn-primary flex items-center gap-2">
                  <span className="material-symbols-outlined text-sm">login</span>Check In
                </button>
              )}
              {todayRec?.check_in && !todayRec?.check_out && (
                <button onClick={handleCheckOut} disabled={actionLoading} className="btn-primary flex items-center gap-2">
                  <span className="material-symbols-outlined text-sm">logout</span>Check Out
                </button>
              )}
            </div>
          </div>
          <p className="text-xs text-outline mt-3 flex items-center gap-1">
            <span className="material-symbols-outlined text-xs">info</span>
            Site check-in is not available for interns. Ask your admin to override attendance if you were on-site.
          </p>
        </div>
      )}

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

      {/* Records */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-container/50">
              <tr className="text-xs text-outline uppercase tracking-wider">
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Check In</th>
                <th className="px-5 py-3">Check Out</th>
                <th className="px-5 py-3">Duration</th>
                <th className="px-5 py-3">Method</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/10">
              {loading ? (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-outline">Loading…</td></tr>
              ) : records.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-outline">No records.</td></tr>
              ) : records.map(r => (
                <tr key={r.id} className="table-row">
                  <td className="px-5 py-3 font-medium">{r.date}</td>
                  <td className="px-5 py-3"><StatusBadge status={r.status} /></td>
                  <td className="px-5 py-3">{r.check_in ?? '—'}</td>
                  <td className="px-5 py-3">{r.check_out ?? '—'}</td>
                  <td className="px-5 py-3">{r.duration_mins != null ? formatDuration(r.duration_mins) : '—'}</td>
                  <td className="px-5 py-3 capitalize text-outline">{r.verification_method}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Override Modal — admin/assistant can set any status including "Present (Site)" for interns */}
      {showOverride && isPriv && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="card p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-5">
              <h3 className="text-lg font-bold font-geist">Override Intern Attendance</h3>
              <button onClick={() => setShowOverride(false)}><span className="material-symbols-outlined">close</span></button>
            </div>
            <form onSubmit={submitOverride} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Intern</label>
                <select className="input" required value={overrideForm.userId}
                  onChange={e => setOverrideForm(f => ({ ...f, userId: e.target.value }))}>
                  <option value="">Select intern…</option>
                  {interns.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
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
                <p className="text-xs text-outline mt-1">Admin can set "Present (Site)" for interns who worked on-site.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-outline uppercase mb-1">Check In</label>
                  <input type="time" className="input" value={overrideForm.checkIn}
                    onChange={e => setOverrideForm(f => ({ ...f, checkIn: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-outline uppercase mb-1">Check Out</label>
                  <input type="time" className="input" value={overrideForm.checkOut}
                    onChange={e => setOverrideForm(f => ({ ...f, checkOut: e.target.value }))} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Reason</label>
                <input type="text" className="input" required placeholder="Reason for override" value={overrideForm.reason}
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
