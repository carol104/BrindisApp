import { useState, type FormEvent } from 'react'
import axios from 'axios'
import { LockKeyhole, LogIn } from 'lucide-react'
import { AdminOrdersView } from './AdminOrdersView'
import { Header } from './Header'
import { loginAdmin } from '../services/api'

const ADMIN_TOKEN_KEY = 'appwhisky_admin_token'

export function AdminPage() {
  const [token, setToken] = useState(
    () => window.sessionStorage.getItem(ADMIN_TOKEN_KEY),
  )
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSubmitting) return

    setIsSubmitting(true)
    setError(null)
    try {
      const response = await loginAdmin({ username, password })
      window.sessionStorage.setItem(ADMIN_TOKEN_KEY, response.access_token)
      setToken(response.access_token)
      setPassword('')
    } catch (loginError) {
      if (axios.isAxiosError<{ detail?: string }>(loginError)) {
        setError(
          loginError.response?.data?.detail ??
            'No se pudo conectar con el servidor de administración.',
        )
      } else {
        setError('No se pudo iniciar sesión. Inténtalo nuevamente.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleLogout = () => {
    window.sessionStorage.removeItem(ADMIN_TOKEN_KEY)
    setToken(null)
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header totalItems={0} showCart={false} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {token ? (
          <AdminOrdersView token={token} onLogout={handleLogout} />
        ) : (
          <section className="mx-auto mt-8 max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-2xl sm:mt-16 sm:p-8">
            <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <LockKeyhole className="h-6 w-6" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight">Acceso Admin</h2>
            <p className="mt-1 text-sm text-slate-400">
              Ingresa tus credenciales para administrar los pedidos.
            </p>

            <form className="mt-6 space-y-4" onSubmit={(event) => void handleLogin(event)}>
              <label className="block space-y-1.5 text-sm font-medium text-slate-300">
                Usuario
                <input
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-slate-100 outline-none transition focus:border-amber-500"
                />
              </label>

              <label className="block space-y-1.5 text-sm font-medium text-slate-300">
                Contraseña
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-slate-100 outline-none transition focus:border-amber-500"
                />
              </label>

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
              >
                <LogIn className="h-4 w-4" />
                {isSubmitting ? 'Ingresando...' : 'Ingresar'}
              </button>
            </form>
          </section>
        )}
      </main>
    </div>
  )
}
