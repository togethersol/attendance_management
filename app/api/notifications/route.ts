import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, err } from '@/lib/api'
import { adminClient } from '@/lib/supabase/admin'

export async function GET(req: NextRequest) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile, supabase } = auth

  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', profile.id)
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) return err(error.message)
  const unread = (data ?? []).filter(n => !n.is_read).length
  return NextResponse.json({ notifications: data, unread })
}

// PUT /api/notifications — mark read
// Body: { ids?: string[] } — if omitted, marks all read
export async function PUT(req: NextRequest) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile } = auth

  const { ids } = await req.json().catch(() => ({ ids: undefined })) as { ids?: string[] }

  let query = adminClient.from('notifications').update({ is_read: true }).eq('user_id', profile.id)
  if (ids?.length) query = query.in('id', ids)

  const { error } = await query
  if (error) return err(error.message)
  return NextResponse.json({ message: 'Marked as read.' })
}
