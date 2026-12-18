import { useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, Clock, RefreshCw, X } from 'lucide-react'
import { fetchMisPedidos } from '../services/api'
import type { Pedido } from '../types/catalogo'
import { formatCurrency } from '../utils/format'

interface CustomerOrdersViewProps {
  isOpen: boolean
  refreshKey: number
  onClose: () => void
}

export function CustomerOrdersView({
  isOpen,
  refreshKey,
  onClose,
}: CustomerOrdersViewProps) {
  const [reloadTick, setReloadTick] = useState(0)
  const queryKey = `${refreshKey}::${reloadTick}`
  const [ordersState, setOrdersState] = useState<{
    resolvedKey: string | null
    pedidos: Pedido[]
    error: string | null
  }>({ resolvedKey: null, pedidos: [], error: null })
  const isLoading = isOpen && ordersState.resolvedKey !== queryKey
  const { pedidos, error } = ordersState

  useEffect(() => {
    if (!isOpen) return
    let cancelled = false
    fetchMisPedidos()
      .then((data) => {
        if (!cancelled) {
          setOrdersState({ resolvedKey: queryKey, pedidos: data, error: null })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setOrdersState((current) => ({
            ...current,
            resolvedKey: queryKey,
            error: 'No se pudo cargar el estado de tus carritos.',
          }))
        }
      })
    return () => {
      cancelled = true
    }
  }, [isOpen, queryKey])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Cerrar mis pedidos"
        className="fixed inset-0 cursor-default bg-slate-950/75 backdrop-blur-sm"
        onClick={onClose}
      />
      <aside
        className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-slate-800 bg-slate-900 shadow-2xl"
        aria-label="Estado de mis carritos"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Mis carritos</h2>
            <p className="text-xs text-slate-400">
              Consulta el estado y el detalle de tus pedidos.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setReloadTick((tick) => tick + 1)}
              aria-label="Actualizar mis pedidos"
              className="rounded-lg border border-slate-800 bg-slate-950/70 p-2 text-slate-400 transition hover:text-amber-300"
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="rounded-lg border border-slate-800 bg-slate-950/70 p-2 text-slate-400 transition hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="border-b border-slate-800 bg-amber-500/5 px-5 py-3 text-xs text-amber-100">
          Puedes enviar otro carrito aunque tengas pedidos pendientes o entregados.
          Cada envío se guarda como un pedido independiente.
        </div>

        {error && (
          <div className="mx-5 mt-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {isLoading && pedidos.length === 0 ? (
            <div className="space-y-3">
              {Array.from({ length: 2 }).map((_, index) => (
                <div
                  key={index}
                  className="h-36 animate-pulse rounded-xl border border-slate-800 bg-slate-950/60"
                />
              ))}
            </div>
          ) : pedidos.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-950/50 px-5 py-12 text-center">
              <p className="font-medium text-slate-200">Todavía no tienes pedidos</p>
              <p className="mt-1 text-sm text-slate-400">
                Cuando envíes un carrito, podrás consultar aquí su estado.
              </p>
            </div>
          ) : (
            pedidos.map((pedido) => {
              const isPending = pedido.estado === 'PENDIENTE'
              return (
                <article
                  key={pedido.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
                    <div>
                      <p className="font-semibold text-slate-100">
                        Pedido {pedido.id.slice(0, 8)}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {new Date(pedido.creado_en).toLocaleString('es-EC', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                          isPending
                            ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                            : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        }`}
                      >
                        {isPending ? (
                          <Clock className="h-3.5 w-3.5" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        {pedido.estado}
                      </span>
                      <strong className="text-amber-400">
                        {formatCurrency(pedido.total)}
                      </strong>
                    </div>
                  </div>
                  <ul className="mt-2 divide-y divide-slate-800/70">
                    {pedido.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 py-2 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-slate-200">
                            {item.producto_nombre}
                          </p>
                          <p className="text-xs text-slate-500">
                            {item.marca} · {item.presentacion}
                          </p>
                        </div>
                        <span className="shrink-0 text-slate-300">
                          x{item.cantidad} · {formatCurrency(item.subtotal)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </article>
              )
            })
          )}
        </div>
      </aside>
    </div>
  )
}
