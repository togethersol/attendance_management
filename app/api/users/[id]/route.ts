import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, requireRole, err } from '@/lib/api'
import { adminClient } from '@/lib/supabase/admin'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile } = auth

  // Own profile OR admin/assistant
  if (profile.id !== id && !['Admin', 'Assistant'].includes(profile.role)) {
    return err('Forbidden', 403)
  }

  const body = await req.json() as Record<string, unknown>
  const updates: Record<string, unknown> = {}

  // Fields anyone can update on their own profile
  const selfFields = ['name', 'phone', 'department']
  // Fields admin can update on any profile
  const adminFields = [...selfFields, 'role', 'status', 'leave_balance']
  // Fields assistant can update on employee/intern
  const assistantFields = [...selfFields, 'status', 'leave_balance']

  let allowed: string[]
  if (profile.role === 'Admin') {
    allowed = adminFields
  } else if (profile.role === 'Assistant') {
    // Check target role
    const { data: target } = await adminClient.from('profiles').select('role').eq('id', id).single()
    if (target && !['Employee', 'Intern'].includes(target.role) && profile.id !== id) {
      return err('Assistants can only update Employee or Intern profiles.')
    }
    allowed = profile.id === id ? selfFields : assistantFields
  } else {
    allowed = selfFields
  }

  for (const k of allowed) {
    if (body[k] !== undefined) updates[k] = body[k]
  }

  if (!Object.keys(updates).length) return err('No valid fields to update.')

  const { data, error } = await adminClient.from('profiles').update(updates).eq('id', id).select().single()
  if (error) return err(error.message)

  await adminClient.from('activity_logs').insert({
    user_id: profile.id, action: 'USER_UPDATED', entity: 'profiles', entity_id: id, data: updates,
  })

  return NextResponse.json({ user: data })
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile } = auth

  const denied = requireRole(profile, ['Admin', 'Assistant'])
  if (denied) return denied

  const { data: target } = await adminClient.from('profiles').select('role,name').eq('id', id).single()
  if (!target) return err('User not found', 404)

  if (profile.role === 'Assistant' && !['Employee', 'Intern'].includes(target.role)) {
    return err('Assistants can only deactivate Employee or Intern accounts.')
  }
  if (id === profile.id) return err('Cannot deactivate your own account.')

  // Soft-delete
  await adminClient.from('profiles').update({ status: 'deleted' }).eq('id', id)

  await adminClient.from('activity_logs').insert({
    user_id: profile.id, action: 'USER_DELETED', entity: 'profiles', entity_id: id,
    data: { name: target.name },
  })

  return NextResponse.json({ message: `${target.name} deactivated.` })
}
