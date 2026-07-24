import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, err } from '@/lib/api'
import { adminClient } from '@/lib/supabase/admin'
import type { TaskPriority } from '@/types'

export async function GET(req: NextRequest) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile, supabase } = auth

  const { data, error } = await supabase
    .from('tasks')
    .select('*, creator:profiles!tasks_created_by_fkey(id,name,role)')
    .order('created_at', { ascending: false })

  if (error) return err(error.message)

  // Enrich assignees
  const allIds = [...new Set((data ?? []).flatMap(t => t.assignee_ids ?? []))]
  let peopleMap: Record<string, { id: string; name: string; role: string }> = {}
  if (allIds.length) {
    const { data: people } = await adminClient.from('profiles').select('id,name,role').in('id', allIds)
    peopleMap = Object.fromEntries((people ?? []).map(p => [p.id, p]))
  }

  const tasks = (data ?? []).map(t => ({
    ...t,
    assignees: (t.assignee_ids ?? []).map((id: string) => peopleMap[id]).filter(Boolean),
  }))

  return NextResponse.json({ tasks })
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile } = auth

  const body = await req.json() as {
    title: string; description?: string; priority?: TaskPriority
    assigneeIds?: string[]; dueDate?: string; tags?: string[]
  }

  if (!body.title) return err('title is required.')

  const assigneeIds = body.assigneeIds?.length ? body.assigneeIds : [profile.id]

  // Employees/Interns can only assign tasks to themselves
  if (!['Admin', 'Assistant'].includes(profile.role)) {
    if (assigneeIds.some(id => id !== profile.id)) {
      return err('Employees can only assign tasks to themselves.')
    }
  }

  const { data, error } = await adminClient.from('tasks').insert({
    title: body.title, description: body.description ?? null,
    priority: body.priority ?? 'medium', status: 'todo',
    assignee_ids: assigneeIds, created_by: profile.id,
    due_date: body.dueDate ?? null, tags: body.tags ?? [],
  }).select().single()

  if (error) return err(error.message)

  // Notify assignees (except creator)
  const toNotify = assigneeIds.filter(id => id !== profile.id)
  if (toNotify.length) {
    await adminClient.from('notifications').insert(
      toNotify.map(uid => ({
        user_id: uid, type: 'task', link: '/tasks',
        title: 'New Task Assigned',
        message: `${profile.name} assigned you: "${body.title}"${body.dueDate ? ` (due ${body.dueDate})` : ''}`,
      }))
    )
  }

  return NextResponse.json({ task: data }, { status: 201 })
}
