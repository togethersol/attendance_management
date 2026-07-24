import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, requireRole, err } from '@/lib/api'
import { adminClient } from '@/lib/supabase/admin'
import { CONFIG } from '@/lib/config'
import { haversineMetres, minutesBetween, formatTime, formatDuration, today } from '@/lib/utils'

// GET /api/attendance?start=YYYY-MM-DD&end=YYYY-MM-DD
export async function GET(req: NextRequest) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile, supabase } = auth

  const start = req.nextUrl.searchParams.get('start') ?? today()
  const end = req.nextUrl.searchParams.get('end') ?? today()
  const userId = req.nextUrl.searchParams.get('userId') // admin can query any user

  let query = supabase
    .from('attendance')
    .select('*, profiles(id,name,role,department)')
    .gte('date', start)
    .lte('date', end)
    .order('date', { ascending: false })

  if (profile.role === 'Employee' || profile.role === 'Intern') {
    query = query.eq('user_id', profile.id)
  } else if (userId) {
    query = query.eq('user_id', userId)
  }
  // Admin/Assistant: if no userId, returns all (RLS limits to own dept for Assistants via app logic)

  const { data, error } = await query
  if (error) return err(error.message)
  return NextResponse.json({ records: data, today: data?.find(r => r.date === today()) ?? null })
}

// POST /api/attendance — check-in
export async function POST(req: NextRequest) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile } = auth

  const { location } = await req.json() as { location?: { lat: number; lng: number } }
  const todayStr = today()

  // Check already checked in
  const { data: existing } = await adminClient
    .from('attendance')
    .select('id,check_in,status')
    .eq('user_id', profile.id)
    .eq('date', todayStr)
    .maybeSingle()

  if (existing?.check_in) {
    return err(`Already checked in today at ${existing.check_in}`)
  }

  // Geofence validation
  let verificationMethod: 'gps' | 'manual' = 'manual'
  let distanceMeters: number | null = null

  if (CONFIG.OFFICE_RADIUS > 0) {
    if (!location?.lat || !location?.lng) {
      return err('Location required. Please enable GPS and try again.')
    }
    distanceMeters = Math.round(haversineMetres(location.lat, location.lng, CONFIG.OFFICE_LAT, CONFIG.OFFICE_LNG))
    if (distanceMeters > CONFIG.OFFICE_RADIUS) {
      return err(`You are ${distanceMeters}m from the office. Must be within ${CONFIG.OFFICE_RADIUS}m.`)
    }
    verificationMethod = 'gps'
  } else if (location?.lat) {
    distanceMeters = Math.round(haversineMetres(location.lat, location.lng, CONFIG.OFFICE_LAT, CONFIG.OFFICE_LNG))
    verificationMethod = 'gps'
  }

  const now = new Date()
  const checkIn = formatTime(now)
  const isLate = checkIn > CONFIG.LATE_THRESHOLD
  const status = isLate ? 'Present-Late' : 'Present'
  const locData = location ? { ...location, distanceMeters } : null

  const upsertData = {
    user_id: profile.id,
    date: todayStr,
    check_in: checkIn,
    check_out: null,
    duration_mins: null,
    status,
    verification_method: verificationMethod,
    location: locData,
  }

  const { data, error } = existing
    ? await adminClient.from('attendance').update(upsertData).eq('id', existing.id).select().single()
    : await adminClient.from('attendance').insert(upsertData).select().single()

  if (error) return err(error.message)

  if (isLate) {
    await adminClient.from('notifications').insert({
      user_id: profile.id, type: 'attendance',
      title: 'Late Arrival Flagged',
      message: `Your check-in at ${checkIn} is marked Late (threshold: ${CONFIG.LATE_THRESHOLD})`,
    })
  }

  await adminClient.from('activity_logs').insert({
    user_id: profile.id, action: 'CHECK_IN', entity: 'attendance', entity_id: data.id,
    data: { checkIn, status, distanceMeters },
  })

  return NextResponse.json({ record: data })
}

// PUT /api/attendance — check-out
export async function PUT(req: NextRequest) {
  const auth = await requireAuth()
  if (!auth.ok) return auth.response
  const { profile } = auth

  const { data: existing } = await adminClient
    .from('attendance')
    .select('id,check_in,check_out')
    .eq('user_id', profile.id)
    .eq('date', today())
    .maybeSingle()

  if (!existing?.check_in) return err('No check-in record for today.')
  if (existing.check_out) return err(`Already checked out at ${existing.check_out}`)

  const checkOut = formatTime(new Date())
  const durationMins = minutesBetween(existing.check_in, checkOut)

  const { data, error } = await adminClient
    .from('attendance')
    .update({ check_out: checkOut, duration_mins: Math.max(0, durationMins) })
    .eq('id', existing.id)
    .select()
    .single()

  if (error) return err(error.message)

  await adminClient.from('activity_logs').insert({
    user_id: profile.id, action: 'CHECK_OUT', entity: 'attendance', entity_id: existing.id,
    data: { checkOut, duration: formatDuration(Math.max(0, durationMins)) },
  })

  return NextResponse.json({ record: data })
}
