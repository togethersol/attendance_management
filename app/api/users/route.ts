import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, requireRole, err } from '@/lib/api'
import { adminClient } from '@/lib/supabase/admin'
import { sendEmail, welcomeEmail } from '@/lib/email'
import type { Role } from '@/types'

export async function GET(req: NextRequest) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile, supabase } = auth

  const denied = requireRole(profile, ['Admin', 'Assistant'])
  if (denied) return denied

  let query = supabase.from('profiles').select('*').neq('status', 'deleted').order('name')

  // Assistants see only their department's employees/interns
  if (profile.role === 'Assistant') {
    query = query.in('role', ['Employee', 'Intern'])
    if (profile.department) query = query.eq('department', profile.department)
  }

  const { data, error } = await query
  if (error) return err(error.message)
  return NextResponse.json({ users: data })
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile } = auth

  const denied = requireRole(profile, ['Admin', 'Assistant'])
  if (denied) return denied

  const body = await req.json() as {
    email: string; name: string; role: Role
    department?: string; phone?: string; joinDate?: string
  }

  if (!body.email || !body.name || !body.role) return err('email, name, role required.')

  // Assistants can only create Employee or Intern
  if (profile.role === 'Assistant' && !['Employee', 'Intern'].includes(body.role)) {
    return err('Assistants can only create Employee or Intern accounts.')
  }

  // Check email uniqueness
  const { data: existing } = await adminClient.auth.admin.listUsers()
  if (existing.users.some(u => u.email === body.email.toLowerCase())) {
    return err('Email already exists.')
  }

  const tempPassword = Math.random().toString(36).slice(-8) + 'Ts1!'

  const { data: authUser, error: authErr } = await adminClient.auth.admin.createUser({
    email: body.email.toLowerCase(),
    password: tempPassword,
    email_confirm: true,
    user_metadata: {
      name: body.name,
      role: body.role,
      department: body.department ?? '',
      phone: body.phone ?? '',
    },
  })

  if (authErr) return err(authErr.message)

  // Update the profile created by trigger with extra fields
  await adminClient.from('profiles').update({
    join_date: body.joinDate ?? new Date().toLocaleDateString('en-CA'),
    phone: body.phone ?? '',
  }).eq('id', authUser.user.id)

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://togethersolutions.vercel.app'
  await sendEmail(body.email, 'Welcome to Together Solutions',
    welcomeEmail(body.name, body.email, tempPassword, appUrl))

  await adminClient.from('activity_logs').insert({
    user_id: profile.id, action: 'USER_CREATED', entity: 'profiles', entity_id: authUser.user.id,
    data: { email: body.email, role: body.role },
  })

  return NextResponse.json({ id: authUser.user.id, message: 'User created. Welcome email sent.' }, { status: 201 })
}
