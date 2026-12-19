import { useEffect, useState } from 'react'
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  RefreshCw,
  User,
  X,
} from 'lucide-react'
import { fetchPedidos, updatePedidoEstado } from '../services/api'
import { ENTREGA_ESTIMADA } from '../constants/pedidos'
import type { EstadoPedido, Pedido } from '../types/catalogo'
import { formatCurrency } from '../utils/format'

type FilterEstado = 'TODOS' | EstadoPedido

interface AdminOrdersViewProps {
  token: string
}

export function AdminOrdersView({ token }: AdminOrdersViewProps) {
  const [filterEstado, setFilterEstado] = useState<FilterEstado>('TODOS')
  const [refreshTick, setRefreshTick] = useState(0)
  const [updatingId, setUpdatingId] = useState<string | null>(null)

  const queryKey = `${filterEstado}::${refreshTick}`
  const [ordersState, setOrdersState] = useState<{
    resolvedKey: string | null
    pedidos: Pedido[]
    error: string | null
  }>({
    resolvedKey: null,
    pedidos: [],
    error: null,
  })

  const isLoading = ordersState.resolvedKey !== queryKey
  const pedidos = ordersState.pedidos
  const error = ordersState.error

  useEffect(() => {
    let cancelled = false

    fetchPedidos(filterEstado === 'TODOS' ? undefined : filterEstado, token)
      .then((data) => {
        if (!cancelled) {
          setOrdersState({
            resolvedKey: queryKey,
            pedidos: data,
            error: null,
          })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setOrdersState((prev) => ({
            ...prev,
            resolvedKey: queryKey,
            error: 'No se pudieron cargar los pedidos del servidor.',
          }))
        }
      })

    return () => {
      cancelled = true
    }
  }, [filterEstado, queryKey, token])

  const handleToggleEstado = async (pedido: Pedido) => {
    const nuevoEstado: EstadoPedido =
      pedido.estado === 'PENDIENTE' ? 'ENTREGADO' : 'PENDIENTE'
    setUpdatingId(pedido.id)
    try {
      const updated = await updatePedidoEstado(pedido.id, nuevoEstado, token)
      setOrdersState((prev) => ({
        ...prev,
        error: null,
        pedidos:
          filterEstado !== 'TODOS' && updated.estado !== filterEstado
            ? prev.pedidos.filter((item) => item.id !== updated.id)
            : prev.pedidos.map((item) =>
                item.id === updated.id ? updated : item,
              ),
      }))
    } catch {
      setOrdersState((prev) => ({
        ...prev,
        error: 'No se pudo actualizar el estado del pedido.',
      }))
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Panel de Pedidos (Admin)
          </h2>
          <p className="text-sm text-slate-400">
            Revisa los carritos enviados por los clientes y márcalos como entregados o pendientes.
          </p>
        </div>

        <div className="self-start">
          <button
            type="button"
            onClick={() => setRefreshTick((tick) => tick + 1)}
            disabled={isLoading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>
      </div>

      {/* Filtros de estado */}
      <div className="flex flex-wrap items-center gap-2">
        {(['TODOS', 'PENDIENTE', 'ENTREGADO', 'CANCELADO'] as const).map((estado) => (
          <button
            key={estado}
            type="button"
            onClick={() => setFilterEstado(estado)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              filterEstado === estado
                ? 'bg-amber-500 text-slate-950'
                : 'border border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
            }`}
          >
            {estado === 'TODOS'
              ? 'Todos'
              : estado === 'PENDIENTE'
                ? 'Pendientes'
                : estado === 'ENTREGADO'
                  ? 'Entregados'
                  : 'Cancelados'}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-44 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"
            />
          ))}
        </div>
      ) : pedidos.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 px-6 py-14 text-center">
          <p className="text-base font-medium text-slate-200">
            No hay pedidos en esta vista
          </p>
          <p className="mt-1 text-sm text-slate-400">
            Cuando un cliente pulse &ldquo;Finalizar compra&rdquo; en el carrito, su lista aparecerá aquí.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {pedidos.map((pedido) => {
            const isPendiente = pedido.estado === 'PENDIENTE'
            const isCancelled = pedido.estado === 'CANCELADO'
            const isUpdating = updatingId === pedido.id
            const fecha = new Date(pedido.creado_en).toLocaleString('es-EC', {
              dateStyle: 'medium',
              timeStyle: 'short',
            })

            return (
              <article
                key={pedido.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
              >
                <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-semibold text-slate-100">
                        <User className="h-3.5 w-3.5 text-amber-400" />
                        {pedido.usuario_nombre} (ID: {pedido.usuario_id})
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          isPendiente
                            ? 'border-amber-500/30 bg-amber-500/15 text-amber-300'
                            : isCancelled
                              ? 'border-rose-500/30 bg-rose-500/15 text-rose-300'
                              : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {isPendiente ? (
                          <Clock className="h-3 w-3" />
                        ) : isCancelled ? (
                          <X className="h-3 w-3" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                        {pedido.estado}
                      </span>
                    </div>
                    <p className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                      <User className="h-3 w-3 text-amber-400" />
                      A nombre de{' '}
                      <strong className="text-slate-300">
                        {pedido.nombre_destinatario || 'No especificado'}
                      </strong>
                    </p>
                    <p className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                      <CalendarDays className="h-3 w-3" />
                      Entrega estimada: {ENTREGA_ESTIMADA}.
                    </p>
                    <p className="text-xs text-slate-400">
                      Pedido <span className="font-mono text-slate-300">{pedido.id.slice(0, 8)}</span> · {fecha}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-left sm:text-right">
                      <p className="text-[11px] uppercase tracking-wider text-slate-500">
                        Total
                      </p>
                      <p className="text-xl font-bold text-amber-400">
                        {formatCurrency(pedido.total)}
                      </p>
                    </div>

                    {!isCancelled && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => void handleToggleEstado(pedido)}
                        className={`rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                          isUpdating
                            ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            : isPendiente
                              ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                              : 'border border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                        }`}
                      >
                        {isUpdating
                          ? 'Guardando...'
                          : isPendiente
                            ? 'Marcar entregado'
                            : 'Marcar pendiente'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Lista de botellas del carrito */}
                <ul className="mt-4 divide-y divide-slate-800/70">
                  {pedido.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-4 py-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-100">
                          {item.producto_nombre}
                        </p>
                        <p className="text-xs text-slate-400">
                          {item.marca} · {item.presentacion} ·{' '}
                          {formatCurrency(item.precio_unitario)} c/u
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-xs font-semibold text-slate-300">
                          x{item.cantidad}
                        </p>
                        <p className="text-sm font-semibold text-slate-100">
                          {formatCurrency(item.subtotal)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
