import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, requireRole, err } from '@/lib/api'
import { adminClient } from '@/lib/supabase/admin'
import { CONFIG } from '@/lib/config'
import { sendEmail, leaveStatusEmail } from '@/lib/email'

// PUT /api/leaves/[id] — approve or reject
// Body: { action: 'approve' | 'reject', notes?: string }
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile } = auth

  const denied = requireRole(profile, ['Admin', 'Assistant'])
  if (denied) return denied

  const { action, notes } = await req.json() as { action: 'approve' | 'reject'; notes?: string }
  if (!['approve', 'reject'].includes(action)) return err('action must be approve or reject.')

  const { data: leave } = await adminClient.from('leave_requests').select('*').eq('id', id).single()
  if (!leave) return err('Leave request not found.', 404)
  if (leave.status !== 'pending') return err(`Leave already ${leave.status}.`)

  const { data: applicant } = await adminClient.from('profiles').select('*').eq('id', leave.user_id).single()
  if (!applicant) return err('Applicant not found.', 404)

  // Permission: assistant can't approve another assistant's leave
  if (applicant.role === 'Assistant' && profile.role !== 'Admin') {
    return err('Only Admin can approve/reject Assistant leaves.')
  }
  if (leave.user_id === profile.id) return err('Cannot approve your own leave.')

  const newStatus = action === 'approve' ? 'approved' : 'rejected'
  await adminClient.from('leave_requests').update({
    status: newStatus, approved_by: profile.id, notes: notes ?? null, updated_at: new Date().toISOString(),
  }).eq('id', id)

  if (action === 'approve') {
    // Deduct balance for paid leaves
    if ((CONFIG.PAID_LEAVE_TYPES as readonly string[]).includes(leave.type)) {
      await adminClient.from('profiles').update({
        leave_balance: Math.max(0, applicant.leave_balance - leave.days),
      }).eq('id', applicant.id)
    }

    // Mark attendance "On Leave" (SQL fn skips days where user already checked in)
    await adminClient.rpc('mark_leave_attendance', {
      p_user_id: applicant.id,
      p_start: leave.start_date,
      p_end: leave.end_date,
    })
  }

  const dateRange = `${leave.start_date} to ${leave.end_date}`
  await adminClient.from('notifications').insert({
    user_id: applicant.id, type: 'leave',
    title: `Leave ${newStatus === 'approved' ? 'Approved ✓' : 'Rejected ✗'}`,
    message: `Your ${leave.type} (${dateRange}) was ${newStatus} by ${profile.name}. ${notes ? `Notes: ${notes}` : ''}`,
  })
  await sendEmail(applicant.email, `Leave ${newStatus} — ${leave.type}`,
    leaveStatusEmail(applicant.name, leave.type, dateRange, newStatus, profile.name, notes))

  await adminClient.from('activity_logs').insert({
    user_id: profile.id, action: `LEAVE_${newStatus.toUpperCase()}`, entity: 'leave_requests', entity_id: id,
    data: { applicant: applicant.name, type: leave.type, notes },
  })

  return NextResponse.json({ message: `Leave ${newStatus}.` })
}

// DELETE /api/leaves/[id] — cancel own pending leave
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile } = auth

  const { data: leave } = await adminClient.from('leave_requests').select('user_id,status').eq('id', id).single()
  if (!leave) return err('Not found', 404)
  if (leave.user_id !== profile.id && !['Admin', 'Assistant'].includes(profile.role)) {
    return err('Forbidden', 403)
  }
  if (leave.status !== 'pending') return err('Can only cancel pending requests.')

  await adminClient.from('leave_requests').delete().eq('id', id)
  return NextResponse.json({ message: 'Leave request cancelled.' })
}
