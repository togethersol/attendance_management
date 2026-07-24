'use client'
import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { today } from '@/lib/utils'
import type { Schedule, Profile } from '@/types'

export default function SchedulesPage() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [schedules, setSchedules] = useState<(Schedule & { creator?: Profile; assignees?: Profile[] })[]>([])
  const [users, setUsers] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [form, setForm] = useState({ title: '', type: 'Work', notes: '', date: today(), endDate: today(), startTime: '09:00', endTime: '17:30', location: '', assigneeIds: [] as string[] })
  const [submitting, setSubmitting] = useState(false)

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3000) }
  const isPriv = profile && ['Admin', 'Assistant'].includes(profile.role)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return
      supabase.from('profiles').select('*').eq('id', user.id).single().then(({ data }) => setProfile(data as Profile))
    })
  }, [])

  const loadSchedules = useCallback(async () => {
    setLoading(true)
    // Fetch 3 months back to 3 months ahead
    const start = new Date(); start.setMonth(start.getMonth() - 3)
    const end = new Date(); end.setMonth(end.getMonth() + 3)
    const res = await fetch(`/api/schedules?start=${start.toLocaleDateString('en-CA')}&end=${end.toLocaleDateString('en-CA')}`)
    const data = await res.json()
    setSchedules(data.schedules ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    if (!profile) return
    loadSchedules()
    if (isPriv) fetch('/api/users').then(r => r.json()).then(d => setUsers(d.users ?? []))
  }, [profile])

  function toggleAssignee(id: string) {
    setForm(f => ({
      ...f,
      assigneeIds: f.assigneeIds.includes(id) ? f.assigneeIds.filter(x => x !== id) : [...f.assigneeIds, id],
    }))
  }

  async function createSchedule(e: React.FormEvent) {
    e.preventDefault()
    if (!form.assigneeIds.length) { showToast('Select at least one assignee.'); return }
    setSubmitting(true)
    const payload = { title: form.title, type: form.type, date: form.date, endDate: form.endDate, startTime: form.startTime, endTime: form.endTime, location: form.location, notes: form.notes, assigneeIds: form.assigneeIds }
    const res = await fetch('/api/schedules', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
    const data = await res.json()
    setSubmitting(false)
    if (!res.ok) showToast(data.error)
    else { showToast('Schedule created!'); setShowCreate(false); setForm({ title: '', type: 'Work', notes: '', date: today(), endDate: today(), startTime: '09:00', endTime: '17:30', location: '', assigneeIds: [] }); loadSchedules() }
  }

  async function deleteSchedule(id: string) {
    const res = await fetch(`/api/schedules/${id}`, { method: 'DELETE' })
    const data = await res.json()
    if (!res.ok) showToast(data.error)
    else { showToast('Schedule deleted.'); loadSchedules() }
  }

  // Group schedules by month
  const grouped: Record<string, typeof schedules> = {}
  schedules.forEach(s => {
    const key = s.date.slice(0, 7)
    ;(grouped[key] = grouped[key] ?? []).push(s)
  })

  return (
    <div className="p-8">
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-deep-emerald text-white px-4 py-3 rounded-xl shadow-lg text-sm font-medium">{toast}</div>
      )}

      <div className="flex justify-between items-end mb-8">
        <div>
          <h1 className="text-4xl font-black font-geist text-deep-emerald">Schedules</h1>
          <p className="text-on-surface-variant mt-1">
            {isPriv ? 'Manage work schedules for your team.' : 'Your assigned schedules.'}
          </p>
        </div>
        {isPriv && (
          <button onClick={() => setShowCreate(true)} className="btn-primary flex items-center gap-2">
            <span className="material-symbols-outlined text-sm">add</span>New Schedule
          </button>
        )}
      </div>

      {loading ? (
        <div className="py-16 text-center text-outline">Loading…</div>
      ) : schedules.length === 0 ? (
        <div className="card p-12 text-center">
          <span className="material-symbols-outlined text-4xl text-outline mb-2 block">calendar_month</span>
          <p className="text-on-surface-variant">No schedules yet{isPriv ? ' — create one above.' : '.'}</p>
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped).sort((a, b) => b[0].localeCompare(a[0])).map(([month, items]) => (
            <div key={month}>
              <h2 className="text-xs font-bold text-outline uppercase tracking-wider mb-3">
                {new Date(month + '-01').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
              </h2>
              <div className="space-y-3">
                {items.map(s => (
                  <div key={s.id} className="card p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-on-surface">{s.title}</p>
                          <span className="badge badge-leave text-xs">{s.type}</span>
                        </div>
                        <p className="text-sm text-outline mt-0.5">
                          {s.date === s.end_date ? s.date : `${s.date} → ${s.end_date}`}
                          {(s.start_time || s.end_time) && ` · ${s.start_time ?? ''} – ${s.end_time ?? ''}`}
                          {s.location && ` · ${s.location}`}
                        </p>
                        {s.notes && <p className="text-xs text-outline mt-1">{s.notes}</p>}
                        {s.assignees && s.assignees.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-2">
                            {s.assignees.map(a => (
                              <span key={a.id} className="badge badge-leave text-xs">{a.name}</span>
                            ))}
                          </div>
                        )}
                      </div>
                      {isPriv && (
                        <button onClick={() => deleteSchedule(s.id)} className="text-xs text-error hover:underline shrink-0">Delete</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="card p-6 w-full max-w-lg my-4">
            <div className="flex justify-between items-center mb-5">
              <h3 className="text-lg font-bold font-geist">New Schedule</h3>
              <button onClick={() => setShowCreate(false)}><span className="material-symbols-outlined">close</span></button>
            </div>
            <form onSubmit={createSchedule} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Title</label>
                <input type="text" className="input" required value={form.title}
                  onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Type</label>
                <select className="input" value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}>
                  {['Work', 'Meeting', 'Site Visit', 'Training', 'Event', 'Other'].map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Notes (opt)</label>
                <input type="text" className="input" value={form.notes}
                  onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-outline uppercase mb-1">Start Date</label>
                  <input type="date" className="input" required value={form.date}
                    onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-outline uppercase mb-1">End Date</label>
                  <input type="date" className="input" required value={form.endDate}
                    onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-outline uppercase mb-1">Start Time</label>
                  <input type="time" className="input" value={form.startTime}
                    onChange={e => setForm(f => ({ ...f, startTime: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-outline uppercase mb-1">End Time</label>
                  <input type="time" className="input" value={form.endTime}
                    onChange={e => setForm(f => ({ ...f, endTime: e.target.value }))} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Location (opt)</label>
                <input type="text" className="input" value={form.location}
                  onChange={e => setForm(f => ({ ...f, location: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Assign To</label>
                <p className="text-xs text-outline mb-2">Select one or more people. Schedules can overlap.</p>
                <div className="border border-outline-variant/30 rounded-xl divide-y divide-outline-variant/20 max-h-48 overflow-y-auto">
                  {users.map(u => (
                    <label key={u.id} className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-surface-container/40">
                      <input type="checkbox" checked={form.assigneeIds.includes(u.id)} onChange={() => toggleAssignee(u.id)}
                        className="rounded" />
                      <span className="text-sm text-on-surface">{u.name}</span>
                      <span className="text-xs text-outline ml-auto">{u.role}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="btn-ghost flex-1">Cancel</button>
                <button type="submit" disabled={submitting} className="btn-primary flex-1">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
