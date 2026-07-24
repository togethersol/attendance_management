'use client'
import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Profile, Role } from '@/types'

const ALL_ROLES: Role[] = ['Admin', 'Assistant', 'Employee', 'Intern']
const LIMITED_ROLES: Role[] = ['Employee', 'Intern']

export default function EmployeesPage() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [users, setUsers] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [showEdit, setShowEdit] = useState<Profile | null>(null)
  const [addForm, setAddForm] = useState({ name: '', email: '', role: 'Employee' as Role, department: '', phone: '' })
  const [editForm, setEditForm] = useState({ name: '', role: 'Employee' as Role, department: '', phone: '', status: 'active', leave_balance: 0 })
  const [submitting, setSubmitting] = useState(false)

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3500) }

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return
      supabase.from('profiles').select('*').eq('id', user.id).single().then(({ data }) => setProfile(data as Profile))
    })
  }, [])

  const isAdmin = profile?.role === 'Admin'
  const allowedRoles = isAdmin ? ALL_ROLES : LIMITED_ROLES

  const loadUsers = useCallback(async () => {
    setLoading(true)
    const res = await fetch('/api/users')
    const data = await res.json()
    setUsers(data.users ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { if (profile) loadUsers() }, [profile, loadUsers])

  async function addUser(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    const res = await fetch('/api/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(addForm) })
    const data = await res.json()
    setSubmitting(false)
    if (!res.ok) showToast(data.error)
    else { showToast('User created! Welcome email sent.'); setShowAdd(false); setAddForm({ name: '', email: '', role: 'Employee', department: '', phone: '' }); loadUsers() }
  }

  function openEdit(u: Profile) {
    setEditForm({ name: u.name, role: u.role, department: u.department ?? '', phone: u.phone ?? '', status: u.status, leave_balance: u.leave_balance })
    setShowEdit(u)
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!showEdit) return
    setSubmitting(true)
    const res = await fetch(`/api/users/${showEdit.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(editForm) })
    const data = await res.json()
    setSubmitting(false)
    if (!res.ok) showToast(data.error)
    else { showToast('User updated.'); setShowEdit(null); loadUsers() }
  }

  async function deleteUser(u: Profile) {
    if (!confirm(`Remove ${u.name}? This is a soft delete — they won't be able to log in.`)) return
    const res = await fetch(`/api/users/${u.id}`, { method: 'DELETE' })
    const data = await res.json()
    if (!res.ok) showToast(data.error)
    else { showToast('User removed.'); loadUsers() }
  }

  const canDelete = (u: Profile) => {
    if (!profile) return false
    if (profile.role === 'Admin') return u.id !== profile.id
    return u.role === 'Employee' || u.role === 'Intern'
  }

  return (
    <div className="p-8">
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-deep-emerald text-white px-4 py-3 rounded-xl shadow-lg text-sm font-medium">{toast}</div>
      )}

      <div className="flex justify-between items-end mb-8">
        <div>
          <h1 className="text-4xl font-black font-geist text-deep-emerald">Employees</h1>
          <p className="text-on-surface-variant mt-1">{users.filter(u => u.status === 'active').length} active members</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="btn-primary flex items-center gap-2">
          <span className="material-symbols-outlined text-sm">person_add</span>Add Member
        </button>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-container/50">
              <tr className="text-xs text-outline uppercase tracking-wider">
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Department</th>
                <th className="px-5 py-3">Leave Balance</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/10">
              {loading ? (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-outline">Loading…</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-outline">No users found.</td></tr>
              ) : users.map(u => (
                <tr key={u.id} className="table-row">
                  <td className="px-5 py-3">
                    <p className="font-medium text-on-surface">{u.name}</p>
                    <p className="text-xs text-outline">{u.email}</p>
                  </td>
                  <td className="px-5 py-3">
                    <span className={`badge ${u.role === 'Admin' ? 'badge-present' : u.role === 'Assistant' ? 'badge-site' : u.role === 'Intern' ? 'badge-leave' : ''}`}>{u.role}</span>
                  </td>
                  <td className="px-5 py-3 text-outline">{u.department ?? '—'}</td>
                  <td className="px-5 py-3">{u.leave_balance} days</td>
                  <td className="px-5 py-3">
                    <span className={`badge ${u.status === 'active' ? 'badge-present' : 'badge-absent'}`}>{u.status}</span>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex gap-2">
                      <button onClick={() => openEdit(u)} className="text-xs text-deep-emerald hover:underline">Edit</button>
                      {canDelete(u) && (
                        <button onClick={() => deleteUser(u)} className="text-xs text-error hover:underline">Remove</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Modal */}
      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="card p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-5">
              <h3 className="text-lg font-bold font-geist">Add Member</h3>
              <button onClick={() => setShowAdd(false)}><span className="material-symbols-outlined">close</span></button>
            </div>
            <form onSubmit={addUser} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Full Name</label>
                <input type="text" className="input" required value={addForm.name}
                  onChange={e => setAddForm(f => ({ ...f, name: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Email</label>
                <input type="email" className="input" required value={addForm.email}
                  onChange={e => setAddForm(f => ({ ...f, email: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Role</label>
                <select className="input" value={addForm.role} onChange={e => setAddForm(f => ({ ...f, role: e.target.value as Role }))}>
                  {allowedRoles.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Department</label>
                <input type="text" className="input" value={addForm.department}
                  onChange={e => setAddForm(f => ({ ...f, department: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Phone (opt)</label>
                <input type="tel" className="input" value={addForm.phone}
                  onChange={e => setAddForm(f => ({ ...f, phone: e.target.value }))} />
              </div>
              <p className="text-xs text-outline">A welcome email with login instructions will be sent automatically.</p>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="btn-ghost flex-1">Cancel</button>
                <button type="submit" disabled={submitting} className="btn-primary flex-1">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {showEdit && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="card p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-5">
              <h3 className="text-lg font-bold font-geist">Edit {showEdit.name}</h3>
              <button onClick={() => setShowEdit(null)}><span className="material-symbols-outlined">close</span></button>
            </div>
            <form onSubmit={saveEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Full Name</label>
                <input type="text" className="input" required value={editForm.name}
                  onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} />
              </div>
              {isAdmin && (
                <div>
                  <label className="block text-xs font-bold text-outline uppercase mb-1">Role</label>
                  <select className="input" value={editForm.role} onChange={e => setEditForm(f => ({ ...f, role: e.target.value as Role }))}>
                    {ALL_ROLES.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Department</label>
                <input type="text" className="input" value={editForm.department}
                  onChange={e => setEditForm(f => ({ ...f, department: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Phone</label>
                <input type="tel" className="input" value={editForm.phone}
                  onChange={e => setEditForm(f => ({ ...f, phone: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Status</label>
                <select className="input" value={editForm.status} onChange={e => setEditForm(f => ({ ...f, status: e.target.value }))}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-outline uppercase mb-1">Leave Balance (days)</label>
                <input type="number" min={0} step={0.5} className="input" value={editForm.leave_balance}
                  onChange={e => setEditForm(f => ({ ...f, leave_balance: parseFloat(e.target.value) }))} />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowEdit(null)} className="btn-ghost flex-1">Cancel</button>
                <button type="submit" disabled={submitting} className="btn-primary flex-1">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
