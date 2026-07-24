'use client'
import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { today } from '@/lib/utils'
import type { LeaveRequest, Profile, LeaveType } from '@/types'

const LEAVE_TYPES: LeaveType[] = ['Casual Leave', 'Sick Leave', 'Earned Leave', 'Maternity Leave', 'Paternity Leave', 'Compensatory Off']

function StatusBadge({ status }: { status: string }) {
  const cls = status === 'approved' ? 'badge-present' : status === 'rejected' ? 'badge-absent' : 'badge-late'
  return <span className={`badge ${cls}`}>{status}</span>
}

export default function LeavesPage() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [leaves, setLeaves] = useState<(LeaveRequest & { profiles?: Profile })[]>([])
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState('')
  const [showApply, setShowApply] = useState(false)
  const [form, setForm] = useState({ type: 'Casual Leave' as LeaveType, startDate: today(), endDate: today(), reason: '' })
  const [submitting, setSubmitting] = useState(false)

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3000) }

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return
      supabase.from('profiles').select('*').eq('id', user.id).single().then(({ data }) => setProfile(data as Profile))
    })
  }, [])

  const isPriv = profile && ['Admin', 'Assistant'].includes(profile.role)

  const loadLeaves = useCallback(async () => {
    setLoading(true)
    const res = await fetch('/api/leaves')
    const data = await res.json()
    setLeaves(data.leaves ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { if (profile) loadLeaves() }, [profile, loadLeaves])

  async function applyLeave(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    const res = await fetch('/api/leaves', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ leaveType: form.type, startDate: form.startDate, endDate: form.endDate, reason: form.reason }) })
    const data = await res.json()
    setSubmitting(false)
    if (!res.ok) showToast(data.error)
    else { showToast('Leave request submitted!'); setShowApply(false); loadLeaves() }
  }

  async function updateLeave(id: string, status: 'approved' | 'rejected') {
    const res = await fetch(`/api/leaves/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) })
    const data = await res.json()
    if (!res.ok) showToast(data.error)
    else { showToast(`Leave ${status}!`); loadLeaves() }
  }

  async function cancelLeave(id: string) {
    const res = await fetch(`/api/leaves/${id}`, { method: 'DELETE' })
    const data = await res.json()
    if (!res.ok) showToast(data.error)
    else { showToast('Leave cancelled.'); loadLeaves() }
  }

  const pending = leaves.filter(l => l.status === 'pending')
  const myLeaves = leaves.filter(l => l.user_id === profile?.id)

  return (
    <div className="p-8">
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-deep-emerald text-white px-4 py-3 rounded-xl shadow-lg text-sm font-medium">{toast}</div>
      )}

      <div className="flex justify-between items-end mb-8">
        <div>
          <h1 className="text-4xl font-black font-geist text-deep-emerald">Leaves</h1>
          <p className="text-on-surface-variant mt-1">
            {isPriv ? `${pending.length} pending request${pending.length !== 1 ? 's' : ''}` : `Balance: ${profile?.leave_balance ?? 0} days`}
          </p>
        </div>
        <button onClick={() => setShowApply(true)} className="btn-primary flex items-center gap-2">
          <span className="material-symbols-outlined text-sm">add</span>Apply Leave
        </button>
      </div>

      {/* Pending approvals for admin/assistant */}
      {isPriv && pending.length > 0 && (
        <div className="mb-6">
          <h2 className="text-sm font-bold text-outline uppercase tracking-wider mb-3">Pending Approval</h2>
          <div className="space-y-3">
            {pending.map(l => (
              <div key={l.id} className="card p-4 flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <p className="font-semibold text-on-surface">{l.profiles?.name ?? 'Unknown'}</p>
                  <p className="text-sm text-outline">{l.type} · {l.start_date} → {l.end_date}</p>
                  <p className="text-xs text-outline mt-1">{l.reason}</p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => updateLeave(l.id, 'approved')} className="btn-primary text-sm py-1.5">Approve</button>
                  <button onClick={() => updateLeave(l.id, 'rejected')} className="btn-danger text-sm py-1.5">Reject</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* All leaves table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-container/50">
              <tr className="text-xs text-outline uppercase tracking-wider">
                {isPriv && <th className="px-5 py-3">Employee</th>}
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">From</th>
                <th className="px-5 py-3">To</th>
                <th className="px-5 py-3">Days</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Reason</th>
                <th className="px-5 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/10">
              {loading ? (
                <tr><td colSpan={8} className="px-5 py-8 text-center text-outline">Loading…</td></tr>
              ) : leaves.length === 0 ? (
                <tr><td colSpan={8} className="px-5 py-8 text-center text-outline">No leave requests.</td></tr>
              ) : (isPriv ? leaves : myLeaves).map(l => (
                <tr key={l.id} className="table-row">
                  {isPriv && <td className="px-5 py-3 font-medium">{l.profiles?.name ?? '—'}</td>}
                  <td className="px-5 py-3">{l.type}</td>
                  <td className="px-5 py-3">{l.start_date}</td>
                  <td className="px-5 py-3">{l.end_date}</td>
                  <td className="px-5 py-3">{l.days}</td>
                  <td className="px-5 py-3"><StatusBadge status={l.status} /></td>
                  <td className="px-5 py-3 text-outline max-w-xs truncate">{l.reason}</td>
                  <td className="px-5 py-3">
                    {l.status === 'pending' && l.user_id === profile?.id && (
                      <button onClick={() => cancelLeave(l.id)} className="text-xs text-error hover:underline">Cancel</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Apply Modal */}
      {showApply && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="card p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-5">
              <h3 className="text-lg font-bold font-geist">Apply for Leave</h3>
              <button onClick={() => setShowApply(false)}><span className="material-symbols-outlined">close</span></button>
            </div>
            <form onSubmit={applyLeave} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Leave Type</label>
                <select className="input" value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value as LeaveType }))}>
                  {LEAVE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-outline uppercase mb-1">From</label>
                  <input type="date" className="input" required value={form.startDate}
                    onChange={e => setForm(f => ({ ...f, startDate: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-outline uppercase mb-1">To</label>
                  <input type="date" className="input" required value={form.endDate}
                    onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Reason</label>
                <textarea className="input" rows={3} required placeholder="Brief reason for leave…"
                  value={form.reason} onChange={e => setForm(f => ({ ...f, reason: e.target.value }))} />
              </div>
              <p className="text-xs text-outline">Leave balance: {profile?.leave_balance ?? 0} days. Paid leaves are deducted only on approval.</p>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowApply(false)} className="btn-ghost flex-1">Cancel</button>
                <button type="submit" disabled={submitting} className="btn-primary flex-1">Submit Request</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
