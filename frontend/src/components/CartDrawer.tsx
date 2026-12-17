import { useEffect } from 'react'
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react'
import type { CartItem } from '../types/catalogo'
import { formatCurrency } from '../utils/format'

interface CartDrawerProps {
  isOpen: boolean
  items: CartItem[]
  subtotal: number
  totalItems: number
  onClose: () => void
  onUpdateQuantity: (inventarioId: string, cantidad: number) => void
  onRemoveItem: (inventarioId: string) => void
  onClearCart: () => void
}

export function CartDrawer({
  isOpen,
  items,
  subtotal,
  totalItems,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
}: CartDrawerProps) {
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

        {/* Lista de ítems */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-800 bg-slate-950 text-slate-500">
                <ShoppingBag className="h-6 w-6" />
              </div>
              <p className="text-sm font-medium text-slate-300">
                El carrito está vacío
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Explora el catálogo y agrega las botellas que desees reservar.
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
                          {producto.presentacion} ·{' '}
                          {formatCurrency(producto.precio_publico)} c/u
                        </p>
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
        <div className="border-t border-slate-800 bg-slate-950/90 px-5 py-4">
          <div className="mb-4 flex items-center justify-between">
            <span className="text-sm text-slate-400">Subtotal estimado</span>
            <span className="text-xl font-bold text-amber-400">
              {formatCurrency(subtotal)}
            </span>
          </div>

          <button
            type="button"
            disabled={items.length === 0}
            onClick={onClearCart}
            className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition ${
              items.length === 0
                ? 'border-slate-800 bg-slate-900 text-slate-600 cursor-not-allowed'
                : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer'
            }`}
          >
            <Trash2 className="h-4 w-4" />
            Vaciar carrito
          </button>
        </div>
      </aside>
    </div>
  )
}
