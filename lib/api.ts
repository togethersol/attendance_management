// Shared API route helpers
import { createClient } from '@/lib/supabase/server'
import type { Profile } from '@/types'
import { NextResponse } from 'next/server'

export type AuthResult =
  | { ok: true; user: { id: string }; profile: Profile; supabase: Awaited<ReturnType<typeof createClient>> }
  | { ok: false; response: NextResponse }

export async function requireAuth(): Promise<AuthResult> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile) return { ok: false, response: NextResponse.json({ error: 'Profile not found' }, { status: 404 }) }

  return { ok: true, user, profile: profile as Profile, supabase }
}

export function requireRole(profile: Profile, roles: string[]): NextResponse | null {
  if (!roles.includes(profile.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  return null
}

export function err(msg: string, status = 400) {
  return NextResponse.json({ error: msg }, { status })
}
