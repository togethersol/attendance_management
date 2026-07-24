'use client'
import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Task, Profile, TaskStatus, TaskPriority } from '@/types'

const COLUMNS: { status: TaskStatus; label: string }[] = [
  { status: 'todo', label: 'To Do' },
  { status: 'in_progress', label: 'In Progress' },
  { status: 'review', label: 'In Review' },
  { status: 'done', label: 'Done' },
]

const PRIORITY_BADGE: Record<TaskPriority, string> = {
  low: 'badge-leave',
  medium: 'badge-late',
  high: 'badge-absent',
  critical: 'badge-absent',
}

const NEXT_STATUS: Partial<Record<TaskStatus, TaskStatus>> = {
  todo: 'in_progress',
  in_progress: 'review',
  review: 'done',
}

export default function TasksPage() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [users, setUsers] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [viewTask, setViewTask] = useState<string | null>(null)
  const [form, setForm] = useState({ title: '', description: '', priority: 'medium' as TaskPriority, dueDate: '', assigneeIds: [] as string[] })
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

  const loadTasks = useCallback(async () => {
    setLoading(true)
    const res = await fetch('/api/tasks')
    const data = await res.json()
    setTasks(data.tasks ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    if (!profile) return
    loadTasks()
    if (isPriv) fetch('/api/users').then(r => r.json()).then(d => setUsers(d.users ?? []))
  }, [profile])

  async function createTask(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    const res = await fetch('/api/tasks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
    const data = await res.json()
    setSubmitting(false)
    if (!res.ok) showToast(data.error)
    else { showToast('Task created!'); setShowAdd(false); setForm({ title: '', description: '', priority: 'medium', dueDate: '', assigneeIds: [] }); loadTasks() }
  }

  async function moveTask(id: string, newStatus: TaskStatus) {
    const res = await fetch(`/api/tasks/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: newStatus }) })
    const data = await res.json()
    if (!res.ok) showToast(data.error)
    else loadTasks()
  }

  async function deleteTask(id: string) {
    const res = await fetch(`/api/tasks/${id}`, { method: 'DELETE' })
    const data = await res.json()
    if (!res.ok) showToast(data.error)
    else { showToast('Task deleted.'); loadTasks() }
  }

  const byStatus = (status: TaskStatus) => tasks.filter(t => t.status === status)

  return (
    <div className="p-8">
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-deep-emerald text-white px-4 py-3 rounded-xl shadow-lg text-sm font-medium">{toast}</div>
      )}

      <div className="flex justify-between items-end mb-8">
        <div>
          <h1 className="text-4xl font-black font-geist text-deep-emerald">Tasks</h1>
          <p className="text-on-surface-variant mt-1">{tasks.length} total tasks</p>
        </div>
        {isPriv && (
          <button onClick={() => setShowAdd(true)} className="btn-primary flex items-center gap-2">
            <span className="material-symbols-outlined text-sm">add</span>New Task
          </button>
        )}
      </div>

      {/* Kanban columns */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {COLUMNS.map(col => (
          <div key={col.status} className="bg-surface-container/40 rounded-2xl p-3">
            <div className="flex items-center justify-between mb-3 px-1">
              <h3 className="text-sm font-bold text-on-surface">{col.label}</h3>
              <span className="text-xs text-outline font-mono bg-outline/10 px-2 py-0.5 rounded-full">{byStatus(col.status).length}</span>
            </div>
            <div className="space-y-2">
              {loading ? (
                <div className="px-3 py-4 text-center text-xs text-outline">Loading…</div>
              ) : byStatus(col.status).length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-outline">Empty</div>
              ) : byStatus(col.status).map(t => (
                <div key={t.id} className="card p-3 cursor-pointer group" onClick={() => setViewTask(viewTask === t.id ? null : t.id)}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-on-surface leading-snug">{t.title}</p>
                    <span className={`badge text-xs shrink-0 ${PRIORITY_BADGE[t.priority]}`}>{t.priority}</span>
                  </div>
                  {t.assignees && t.assignees.length > 0 && <p className="text-xs text-outline mt-1">{t.assignees.map(a => a.name).join(', ')}</p>}
                  {t.due_date && <p className="text-xs text-outline mt-0.5">Due: {t.due_date}</p>}
                  {viewTask === t.id && (
                    <div className="mt-2 pt-2 border-t border-outline-variant/20 space-y-2">
                      {t.description && <p className="text-xs text-on-surface-variant">{t.description}</p>}
                      <div className="flex gap-2 flex-wrap">
                        {NEXT_STATUS[t.status] && (
                          <button onClick={e => { e.stopPropagation(); moveTask(t.id, NEXT_STATUS[t.status]!) }}
                            className="text-xs btn-ghost py-1">
                            Move to {COLUMNS.find(c => c.status === NEXT_STATUS[t.status])?.label}
                          </button>
                        )}
                        {isPriv && (
                          <button onClick={e => { e.stopPropagation(); deleteTask(t.id) }}
                            className="text-xs text-error hover:underline py-1">Delete</button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* New Task Modal */}
      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="card p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-5">
              <h3 className="text-lg font-bold font-geist">New Task</h3>
              <button onClick={() => setShowAdd(false)}><span className="material-symbols-outlined">close</span></button>
            </div>
            <form onSubmit={createTask} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Title</label>
                <input type="text" className="input" required value={form.title}
                  onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Description (opt)</label>
                <textarea className="input" rows={3} value={form.description}
                  onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-outline uppercase mb-1">Priority</label>
                  <select className="input" value={form.priority} onChange={e => setForm(f => ({ ...f, priority: e.target.value as TaskPriority }))}>
                    {['low', 'medium', 'high', 'critical'].map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-outline uppercase mb-1">Due Date</label>
                  <input type="date" className="input" value={form.dueDate}
                    onChange={e => setForm(f => ({ ...f, dueDate: e.target.value }))} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Assign To</label>
                <select className="input" value={form.assigneeIds[0] ?? ''} onChange={e => setForm(f => ({ ...f, assigneeIds: e.target.value ? [e.target.value] : [] }))}>
                  <option value="">Unassigned (self)</option>
                  {users.map(u => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
                </select>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="btn-ghost flex-1">Cancel</button>
                <button type="submit" disabled={submitting} className="btn-primary flex-1">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
