'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { Profile } from '@/types'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

const ADMIN_NAV = [
  { href: '/', icon: 'dashboard', label: 'Dashboard' },
  { href: '/attendance', icon: 'calendar_today', label: 'Attendance' },
  { href: '/leaves', icon: 'event_available', label: 'Leaves' },
  { href: '/tasks', icon: 'assignment', label: 'Tasks' },
  { href: '/schedules', icon: 'schedule', label: 'Schedules' },
  { href: '/employees', icon: 'group', label: 'Employees' },
  { href: '/interns', icon: 'school', label: 'Interns' },
]

const EMPLOYEE_NAV = [
  { href: '/', icon: 'dashboard', label: 'Dashboard' },
  { href: '/attendance', icon: 'calendar_today', label: 'Attendance' },
  { href: '/leaves', icon: 'event_available', label: 'Leaves' },
  { href: '/tasks', icon: 'assignment', label: 'Tasks' },
  { href: '/schedules', icon: 'schedule', label: 'Schedules' },
]

interface Props { profile: Profile }

export default function Sidebar({ profile }: Props) {
  const pathname = usePathname()
  const router = useRouter()
  const isPriv = ['Admin', 'Assistant'].includes(profile.role)
  const nav = isPriv ? ADMIN_NAV : EMPLOYEE_NAV

  async function logout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
  }

  return (
    <aside className="w-60 shrink-0 h-screen sticky top-0 flex flex-col border-r border-outline-variant/30 bg-white/60 backdrop-blur-sm p-4">
      {/* Brand */}
      <div className="flex items-center gap-2.5 px-2 mb-8">
        <div className="w-9 h-9 rounded-xl bg-deep-emerald text-white font-black font-geist flex items-center justify-center text-sm">TS</div>
        <div>
          <p className="text-sm font-bold font-geist text-deep-emerald leading-tight">Together</p>
          <p className="text-xs text-outline leading-tight">Solutions</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-0.5">
        {nav.map(item => (
          <Link key={item.href} href={item.href}>
            <div className={`nav-item ${(item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)) ? 'active' : ''}`}>
              <span className="material-symbols-outlined">{item.icon}</span>
              {item.label}
            </div>
          </Link>
        ))}
      </nav>

      {/* Profile + logout */}
      <div className="mt-4 pt-4 border-t border-outline-variant/30 space-y-1">
        <div className="px-3 py-2">
          <p className="text-sm font-semibold text-on-surface truncate">{profile.name}</p>
          <p className="text-xs text-outline truncate">{profile.role} · {profile.department || 'No dept'}</p>
        </div>
        <button onClick={logout} className="nav-item w-full text-error hover:bg-error-container/30">
          <span className="material-symbols-outlined">logout</span>
          Sign Out
        </button>
      </div>
    </aside>
  )
}
