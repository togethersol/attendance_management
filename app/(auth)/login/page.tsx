'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

export default function LoginPage() {
  const router = useRouter()
  const supabase = createClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [resetting, setResetting] = useState(false)

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) { setError(error.message); setLoading(false); return }
    router.push('/')
    router.refresh()
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault()
    if (!email) { setError('Enter your email first.'); return }
    setResetting(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${location.origin}/reset-password`,
    })
    setResetting(false)
    if (error) setError(error.message)
    else setError('Password reset email sent. Check your inbox.')
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-deep-emerald/5 via-surface to-neon-highlight/10 p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-deep-emerald text-white text-2xl font-black font-geist mb-4">
            TS
          </div>
          <h1 className="text-2xl font-black font-geist text-deep-emerald">Together Solutions</h1>
          <p className="text-sm text-outline mt-1">Workforce Management System</p>
        </div>

        <div className="card p-8">
          <h2 className="text-xl font-bold font-geist mb-6">Sign In</h2>

          {error && (
            <div className={`mb-4 p-3 rounded-xl text-sm ${error.includes('sent') ? 'bg-blue-50 text-blue-700' : 'bg-error-container text-error'}`}>
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-outline uppercase tracking-wider mb-1.5">Email</label>
              <input
                type="email" required autoComplete="email"
                className="input" placeholder="you@togethersolutions.in"
                value={email} onChange={e => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-outline uppercase tracking-wider mb-1.5">Password</label>
              <input
                type="password" required autoComplete="current-password"
                className="input" placeholder="••••••••"
                value={password} onChange={e => setPassword(e.target.value)}
              />
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full py-3 mt-2">
              {loading ? 'Signing in…' : 'Sign In'}
            </button>
          </form>

          <button
            onClick={handleReset}
            disabled={resetting}
            className="mt-4 w-full text-center text-sm text-outline hover:text-deep-emerald transition-colors"
          >
            {resetting ? 'Sending…' : 'Forgot password?'}
          </button>
        </div>

        <p className="text-center text-xs text-outline mt-6">
          Together Solutions © {new Date().getFullYear()}
        </p>
      </div>
    </div>
  )
}
