import { useEffect, useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  Minus,
  Plus,
  Send,
  ShoppingBag,
  Trash2,
  User,
  X,
} from 'lucide-react'
import { ProductPrice } from './ProductPrice'
import { ENTREGA_ESTIMADA } from '../constants/pedidos'
import type { CartItem, Pedido } from '../types/catalogo'
import { formatCurrency } from '../utils/format'

interface CartDrawerProps {
  isOpen: boolean
  items: CartItem[]
  subtotal: number
  totalItems: number
  isSubmitting: boolean
  checkoutError: string | null
  lastOrder: Pedido | null
  onClose: () => void
  onUpdateQuantity: (inventarioId: string, cantidad: number) => void
  onRemoveItem: (inventarioId: string) => void
  onClearCart: () => void
  onCheckout: (details: {
    nombre_destinatario: string | null
  }) => void
}

export function CartDrawer({
  isOpen,
  items,
  subtotal,
  totalItems,
  isSubmitting,
  checkoutError,
  lastOrder,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onCheckout,
}: CartDrawerProps) {
  const [nombreDestinatario, setNombreDestinatario] = useState('')

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer */}
      <aside
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-slate-900 shadow-2xl"
        aria-label="Carrito de compras"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Tu carrito
              </h2>
              <p className="text-xs text-slate-400">
                {totalItems} {totalItems === 1 ? 'botella' : 'botellas'} seleccionadas
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar carrito"
            className="rounded-lg border border-slate-800 bg-slate-950/70 p-2 text-slate-400 transition hover:text-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Identificador fijo sin login */}
        <div className="flex items-center justify-between border-b border-slate-800/80 bg-slate-950/60 px-5 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <User className="h-3.5 w-3.5 text-amber-400" />
            Cliente actual: <strong className="text-slate-100">Usuario #1</strong>
          </span>
          <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-400">
            ID: 1
          </span>
        </div>

        {/* Lista de ítems */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="mb-4 space-y-3">
            <label className="block space-y-1.5 text-xs font-medium text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-amber-400" />
                Nombre y apellido (opcional)
              </span>
              <input
                autoComplete="name"
                maxLength={120}
                value={nombreDestinatario}
                onChange={(event) => setNombreDestinatario(event.target.value)}
                placeholder="¿A nombre de quién?"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-500"
              />
            </label>
            <p className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs text-slate-400">
              <CalendarDays className="h-3.5 w-3.5 text-amber-400" />
              Entrega estimada: {ENTREGA_ESTIMADA}.
            </p>
          </div>

          {lastOrder && items.length === 0 && (
            <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-left">
              <div className="flex items-center gap-2 text-emerald-300">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <p className="text-sm font-semibold">
                  ¡Compra enviada al administrador!
                </p>
              </div>
              <p className="mt-1.5 text-xs text-emerald-200/80">
                Pedido a nombre de{' '}
                <strong>
                  {lastOrder.nombre_destinatario || lastOrder.usuario_nombre}
                </strong>{' '}
                (ID{' '}
                {lastOrder.usuario_id}) por{' '}
                <strong>{formatCurrency(lastOrder.total)}</strong> quedó registrado
                como <strong>{lastOrder.estado}</strong>.
              </p>
              <p className="mt-1 text-xs text-emerald-200/80">
                Entrega estimada: {ENTREGA_ESTIMADA}.
              </p>
              <p className="mt-1 font-mono text-[11px] text-emerald-300/70">
                Pedido: {lastOrder.id.slice(0, 8)}
              </p>
            </div>
          )}

          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-800 bg-slate-950 text-slate-500">
                <ShoppingBag className="h-6 w-6" />
              </div>
              <p className="text-sm font-medium text-slate-300">
                El carrito está vacío
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Explora el catálogo y agrega las botellas que desees comprar.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {items.map(({ producto, cantidad }) => {
                const reachedMax = cantidad >= producto.stock_actual
                return (
                  <li
                    key={producto.inventario_id}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-amber-400">
                          {producto.marca}
                        </p>
                        <h3 className="truncate text-sm font-semibold text-slate-100">
                          {producto.producto}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {producto.presentacion}
                        </p>
                        <div className="mt-1">
                          <ProductPrice
                            originalPrice={producto.precio_original}
                            currentPrice={producto.precio_publico}
                            discountPercent={producto.descuento_porcentaje}
                            variant="compact"
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(producto.inventario_id)}
                        aria-label={`Eliminar ${producto.producto}`}
                        className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-3">
                      <div className="inline-flex items-center rounded-lg border border-slate-800 bg-slate-900">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantity(producto.inventario_id, cantidad - 1)
                          }
                          aria-label="Disminuir cantidad"
                          className="p-1.5 text-slate-300 transition hover:text-amber-400 cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-7 text-center text-xs font-semibold text-slate-100">
                          {cantidad}
                        </span>
                        <button
                          type="button"
                          disabled={reachedMax}
                          onClick={() =>
                            onUpdateQuantity(producto.inventario_id, cantidad + 1)
                          }
                          aria-label="Aumentar cantidad"
                          className={`p-1.5 transition ${
                            reachedMax
                              ? 'text-slate-600 cursor-not-allowed'
                              : 'text-slate-300 hover:text-amber-400 cursor-pointer'
                          }`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="text-right">
                        <p className="text-sm font-bold text-slate-100">
                          {formatCurrency(producto.precio_publico * cantidad)}
                        </p>
                        {reachedMax && (
                          <p className="text-[10px] text-amber-400/90">
                            Máximo en stock ({producto.stock_actual})
                          </p>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        <div className="space-y-3 border-t border-slate-800 bg-slate-950/90 px-5 py-4">
          {checkoutError && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {checkoutError}
            </p>
          )}

          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-400">Total a pagar</span>
            <span className="text-xl font-bold text-amber-400">
              {formatCurrency(subtotal)}
            </span>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-500">
            Puedes enviar varios carritos; no necesitas esperar a que un pedido pendiente sea entregado.
          </p>

          <button
            type="button"
            disabled={items.length === 0 || isSubmitting}
            onClick={() =>
              onCheckout({
                nombre_destinatario: nombreDestinatario.trim() || null,
              })
            }
            className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${
              items.length === 0 || isSubmitting
                ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                : 'bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer'
            }`}
          >
            <Send className="h-4 w-4" />
            {isSubmitting ? 'Enviando pedido...' : 'Finalizar compra'}
          </button>

          <button
            type="button"
            disabled={items.length === 0 || isSubmitting}
            onClick={onClearCart}
            className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-medium transition ${
              items.length === 0 || isSubmitting
                ? 'border-slate-800 bg-slate-900 text-slate-600 cursor-not-allowed'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer'
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Vaciar carrito
          </button>
        </div>
      </aside>
    </div>
  )
}
