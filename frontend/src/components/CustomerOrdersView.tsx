import { useEffect, useState } from 'react'
import axios from 'axios'
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  PackagePlus,
  RefreshCw,
  Save,
  ShoppingBag,
  Trash2,
  User,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { ENTREGA_ESTIMADA } from '../constants/pedidos'
import {
  cancelMiPedido,
  fetchMisPedidos,
  fetchProductos,
  updateMiPedido,
} from '../services/api'
import type { Pedido, Producto } from '../types/catalogo'
import { formatCurrency } from '../utils/format'
import { Header } from './Header'

interface DraftOrderItem {
  inventario_id: string
  producto_nombre: string
  marca: string
  presentacion: string
  cantidad: number
  precio_unitario: number
}

function getRequestError(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ detail?: string }>(error)) {
    return error.response?.data?.detail ?? fallback
  }
  return fallback
}

export function CustomerOrdersView() {
  const [reloadTick, setReloadTick] = useState(0)
  const [ordersState, setOrdersState] = useState<{
    resolvedTick: number | null
    pedidos: Pedido[]
    error: string | null
  }>({ resolvedTick: null, pedidos: [], error: null })
  const [productos, setProductos] = useState<Producto[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftItems, setDraftItems] = useState<DraftOrderItem[]>([])
  const [nombreDestinatario, setNombreDestinatario] = useState('')
  const [productoToAdd, setProductoToAdd] = useState('')
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const pedidos = ordersState.pedidos
  const isLoading = ordersState.resolvedTick !== reloadTick

  useEffect(() => {
    let cancelled = false
    fetchMisPedidos()
      .then((data) => {
        if (!cancelled) {
          setOrdersState({
            resolvedTick: reloadTick,
            pedidos: data,
            error: null,
          })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setOrdersState((current) => ({
            ...current,
            resolvedTick: reloadTick,
            error: 'No se pudieron cargar tus pedidos.',
          }))
        }
      })
    return () => {
      cancelled = true
    }
  }, [reloadTick])

  useEffect(() => {
    let cancelled = false
    fetchProductos()
      .then((data) => {
        if (!cancelled) setProductos(data)
      })
      .catch(() => {
        if (!cancelled) {
          setActionError('No se pudo cargar el catálogo para agregar productos.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  const beginEdit = (pedido: Pedido) => {
    setEditingId(pedido.id)
    setDraftItems(
      pedido.items.map((item) => ({
        inventario_id: item.inventario_item_id,
        producto_nombre: item.producto_nombre,
        marca: item.marca,
        presentacion: item.presentacion,
        cantidad: item.cantidad,
        precio_unitario: item.precio_unitario,
      })),
    )
    setNombreDestinatario(pedido.nombre_destinatario ?? '')
    setProductoToAdd('')
    setActionError(null)
  }

  const cancelEdit = () => {
    setEditingId(null)
    setDraftItems([])
    setActionError(null)
  }

  const addProduct = () => {
    const producto = productos.find(
      (item) => item.inventario_id === productoToAdd,
    )
    if (!producto) return

    setDraftItems((current) => {
      const existing = current.find(
        (item) => item.inventario_id === producto.inventario_id,
      )
      if (existing) {
        return current.map((item) =>
          item.inventario_id === producto.inventario_id
            ? { ...item, cantidad: item.cantidad + 1 }
            : item,
        )
      }
      return [
        ...current,
        {
          inventario_id: producto.inventario_id,
          producto_nombre: producto.producto,
          marca: producto.marca,
          presentacion: producto.presentacion,
          cantidad: 1,
          precio_unitario: producto.precio_publico,
        },
      ]
    })
    setProductoToAdd('')
  }

  const handleSave = async (pedido: Pedido) => {
    if (
      updatingId ||
      draftItems.length === 0 ||
      draftItems.some((item) => !Number.isInteger(item.cantidad) || item.cantidad < 1)
    ) {
      return
    }

    setUpdatingId(pedido.id)
    setActionError(null)
    try {
      const updated = await updateMiPedido(pedido.id, {
        nombre_destinatario: nombreDestinatario.trim() || null,
        items: draftItems.map(({ inventario_id, cantidad }) => ({
          inventario_id,
          cantidad,
        })),
      })
      setOrdersState((current) => ({
        ...current,
        pedidos: current.pedidos.map((item) =>
          item.id === updated.id ? updated : item,
        ),
      }))
      cancelEdit()
    } catch (error) {
      setActionError(getRequestError(error, 'No se pudo actualizar el pedido.'))
    } finally {
      setUpdatingId(null)
    }
  }

  const handleCancel = async (pedido: Pedido) => {
    if (
      updatingId ||
      !window.confirm(`¿Quieres cancelar el pedido ${pedido.id.slice(0, 8)}?`)
    ) {
      return
    }
    setUpdatingId(pedido.id)
    setActionError(null)
    try {
      const cancelled = await cancelMiPedido(pedido.id)
      setOrdersState((current) => ({
        ...current,
        pedidos: current.pedidos.map((item) =>
          item.id === cancelled.id ? cancelled : item,
        ),
      }))
      if (editingId === pedido.id) cancelEdit()
    } catch (error) {
      setActionError(getRequestError(error, 'No se pudo cancelar el pedido.'))
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header totalItems={0} showCart={false} showOrders={false} />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link
              to="/"
              className="mb-3 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
            >
              <ShoppingBag className="h-4 w-4" />
              Seguir comprando
            </Link>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Mis pedidos
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Consulta, edita o cancela tus pedidos pendientes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setReloadTick((tick) => tick + 1)}
            disabled={isLoading}
            className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300 disabled:opacity-50 sm:self-auto"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>

        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-100">
          Puedes editar o cancelar un pedido mientras siga pendiente. Al
          cancelarlo, sus unidades vuelven a estar disponibles.
        </div>

        {(ordersState.error || actionError) && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            {actionError ?? ordersState.error}
          </div>
        )}

        {isLoading && pedidos.length === 0 ? (
          <div className="space-y-4">
            {Array.from({ length: 2 }).map((_, index) => (
              <div
                key={index}
                className="h-48 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"
              />
            ))}
          </div>
        ) : pedidos.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 px-6 py-14 text-center">
            <p className="text-base font-medium text-slate-200">
              Todavía no tienes pedidos
            </p>
            <p className="mt-1 text-sm text-slate-400">
              Cuando envíes un carrito, podrás consultar aquí su estado.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {pedidos.map((pedido) => {
              const isPending = pedido.estado === 'PENDIENTE'
              const isEditing = editingId === pedido.id
              const isUpdating = updatingId === pedido.id
              const items = isEditing ? draftItems : pedido.items.map((item) => ({
                inventario_id: item.inventario_item_id,
                producto_nombre: item.producto_nombre,
                marca: item.marca,
                presentacion: item.presentacion,
                cantidad: item.cantidad,
                precio_unitario: item.precio_unitario,
              }))

              return (
                <article
                  key={pedido.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-6"
                >
                  <div className="flex flex-col gap-4 border-b border-slate-800 pb-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-slate-100">
                          Pedido {pedido.id.slice(0, 8)}
                        </h3>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                            pedido.estado === 'PENDIENTE'
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                              : pedido.estado === 'ENTREGADO'
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                          }`}
                        >
                          {pedido.estado === 'PENDIENTE' ? (
                            <Clock className="h-3.5 w-3.5" />
                          ) : pedido.estado === 'ENTREGADO' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <X className="h-3.5 w-3.5" />
                          )}
                          {pedido.estado}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400">
                        Creado{' '}
                        {new Date(pedido.creado_en).toLocaleString('es-EC', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </p>
                      <p className="inline-flex items-center gap-1.5 text-sm text-slate-300">
                        <User className="h-3.5 w-3.5 text-amber-400" />
                        A nombre de{' '}
                        <strong className="text-slate-100">
                          {pedido.nombre_destinatario || 'No especificado'}
                        </strong>
                      </p>
                      <p className="inline-flex items-center gap-1.5 text-sm text-slate-400">
                        <CalendarDays className="h-3.5 w-3.5" />
                        Entrega estimada: {ENTREGA_ESTIMADA}.
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-4 sm:justify-end">
                      <span className="text-xl font-bold text-amber-400">
                        {formatCurrency(pedido.total)}
                      </span>
                      {isPending && !isEditing && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => beginEdit(pedido)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => void handleCancel(pedido)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 px-3 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/10 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Cancelar
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {isEditing && (
                    <div className="mt-4">
                      <label className="space-y-1 text-xs font-medium text-slate-400">
                        Nombre y apellido (opcional)
                        <input
                          autoComplete="name"
                          maxLength={120}
                          value={nombreDestinatario}
                          onChange={(event) => setNombreDestinatario(event.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-500"
                        />
                      </label>
                    </div>
                  )}

                  <ul className="mt-3 divide-y divide-slate-800/70">
                    {items.map((item) => (
                      <li
                        key={item.inventario_id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-100">
                            {item.producto_nombre}
                          </p>
                          <p className="text-xs text-slate-400">
                            {item.marca} · {item.presentacion} ·{' '}
                            {formatCurrency(item.precio_unitario)} c/u
                          </p>
                        </div>
                        {isEditing ? (
                          <div className="flex items-center gap-2">
                            <input
                              aria-label={`Cantidad de ${item.producto_nombre}`}
                              type="number"
                              min="1"
                              step="1"
                              value={item.cantidad}
                              onChange={(event) => {
                                const cantidad = Number(event.target.value)
                                setDraftItems((current) =>
                                  current.map((draft) =>
                                    draft.inventario_id === item.inventario_id
                                      ? { ...draft, cantidad }
                                      : draft,
                                  ),
                                )
                              }}
                              className="w-20 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-center text-sm text-slate-100"
                            />
                            <button
                              type="button"
                              aria-label={`Quitar ${item.producto_nombre}`}
                              onClick={() =>
                                setDraftItems((current) =>
                                  current.filter(
                                    (draft) => draft.inventario_id !== item.inventario_id,
                                  ),
                                )
                              }
                              className="rounded-lg p-2 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-300"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <span className="shrink-0 text-sm text-slate-300">
                            x{item.cantidad} ·{' '}
                            {formatCurrency(item.precio_unitario * item.cantidad)}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>

                  {isEditing && (
                    <div className="mt-4 space-y-4 border-t border-slate-800 pt-4">
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <select
                          aria-label="Agregar producto"
                          value={productoToAdd}
                          onChange={(event) => setProductoToAdd(event.target.value)}
                          className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                        >
                          <option value="">Agregar un producto...</option>
                          {productos.map((producto) => (
                            <option
                              key={producto.inventario_id}
                              value={producto.inventario_id}
                            >
                              {producto.producto} · {producto.presentacion} · stock{' '}
                              {producto.stock_actual}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!productoToAdd}
                          onClick={addProduct}
                          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300 disabled:opacity-50"
                        >
                          <PackagePlus className="h-4 w-4" />
                          Agregar producto
                        </button>
                      </div>
                      <div className="flex flex-col-reverse justify-between gap-3 sm:flex-row sm:items-center">
                        <p className="text-sm text-slate-300">
                          Nuevo total:{' '}
                          <strong className="text-amber-400">
                            {formatCurrency(
                              draftItems.reduce(
                                (total, item) =>
                                  total + item.precio_unitario * item.cantidad,
                                0,
                              ),
                            )}
                          </strong>
                        </p>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={cancelEdit}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300"
                          >
                            <X className="h-4 w-4" />
                            Descartar
                          </button>
                          <button
                            type="button"
                            disabled={
                              isUpdating ||
                              draftItems.length === 0 ||
                              draftItems.some(
                                (item) =>
                                  !Number.isInteger(item.cantidad) ||
                                  item.cantidad < 1,
                              )
                            }
                            onClick={() => void handleSave(pedido)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50"
                          >
                            <Save className="h-4 w-4" />
                            {isUpdating ? 'Guardando...' : 'Guardar cambios'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </main>
    </div>
  )
}
