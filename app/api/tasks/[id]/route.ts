import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, requireRole, err } from '@/lib/api'
import { adminClient } from '@/lib/supabase/admin'
import type { TaskStatus } from '@/types'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile } = auth

  const { data: task } = await adminClient.from('tasks').select('*').eq('id', id).single()
  if (!task) return err('Task not found', 404)

  const isPriv = ['Admin', 'Assistant'].includes(profile.role)
  const isAssignee = (task.assignee_ids ?? []).includes(profile.id)
  const isCreator = task.created_by === profile.id

  if (!isPriv && !isAssignee && !isCreator) return err('Forbidden', 403)

  const body = await req.json() as Partial<{
    title: string; description: string; priority: string; status: TaskStatus
    progress: number; dueDate: string; tags: string[]; assigneeIds: string[]
  }>

  // Status transition rules
  if (body.status) {
    const curr = task.status as TaskStatus
    const next = body.status
    // Employees can move todo→inprogress, inprogress→review only
    if (!isPriv) {
      if (curr === 'todo' && next !== 'inprogress') return err('Can only move to In Progress from To Do.')
      if (curr === 'inprogress' && next !== 'review') return err('Can only submit for Review from In Progress.')
      if (curr === 'review') return err('Admin/Assistant must approve from Review.')
    }
    // Only admin/assistant can move to done (approval)
    if (next === 'done' && !isPriv) return err('Only Admin/Assistant can mark tasks done.')
  }

  const updates: Record<string, unknown> = {}
  if (body.title !== undefined) updates.title = body.title
  if (body.description !== undefined) updates.description = body.description
  if (body.priority !== undefined) updates.priority = body.priority
  if (body.status !== undefined) updates.status = body.status
  if (body.progress !== undefined) updates.progress = body.progress
  if (body.dueDate !== undefined) updates.due_date = body.dueDate
  if (body.tags !== undefined) updates.tags = body.tags
  if (body.assigneeIds !== undefined && isPriv) updates.assignee_ids = body.assigneeIds

  const { data, error } = await adminClient.from('tasks').update(updates).eq('id', id).select().single()
  if (error) return err(error.message)

  await adminClient.from('activity_logs').insert({
    user_id: profile.id, action: 'TASK_UPDATED', entity: 'tasks', entity_id: id, data: updates,
  })

  return NextResponse.json({ task: data })
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile } = auth

  const denied = requireRole(profile, ['Admin', 'Assistant'])
  if (denied) return denied

  await adminClient.from('tasks').delete().eq('id', id)
  return NextResponse.json({ message: 'Task deleted.' })
}

// GET /api/tasks/[id] — fetch single task with comments
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { supabase } = auth

  const { data: task } = await supabase.from('tasks').select('*').eq('id', id).single()
  if (!task) return err('Not found', 404)

  const { data: comments } = await supabase
    .from('task_comments')
    .select('*, profiles(id,name,role)')
    .eq('task_id', id)
    .order('created_at')

  return NextResponse.json({ task, comments: comments ?? [] })
}
