import { useEffect, useState } from 'react'
import { Minus, Plus, ShieldCheck, Trash2, Wine, X } from 'lucide-react'
import { ProductPrice } from './ProductPrice'
import { fetchProductoDetalle } from '../services/api'
import type { Producto, ProductoDetalle } from '../types/catalogo'
import {
  formatEstadoFiscal,
  getStockBadgeInfo,
} from '../utils/format'

interface ProductDetailModalProps {
  producto: Producto
  inCartQuantity: number
  onClose: () => void
  onAdd: (producto: Producto) => void
  onUpdateQuantity: (inventarioId: string, cantidad: number) => void
  onRemove: (inventarioId: string) => void
}

export function ProductDetailModal({
  producto,
  inCartQuantity,
  onClose,
  onAdd,
  onUpdateQuantity,
  onRemove,
}: ProductDetailModalProps) {
  const [detalle, setDetalle] = useState<ProductoDetalle | null>(null)
  const [loadingDetalle, setLoadingDetalle] = useState(true)

  useEffect(() => {
    let cancelled = false

    fetchProductoDetalle(producto.inventario_id)
      .then((data) => {
        if (!cancelled) {
          setDetalle(data)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDetalle(null)
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingDetalle(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [producto.inventario_id])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const activeData = detalle ?? producto
  const stockBadge = getStockBadgeInfo(activeData.stock_actual)
  const isOutOfStock = activeData.stock_actual <= 0
  const reachedLimit = inCartQuantity >= activeData.stock_actual

  const specs = [
    {
      label: 'Subcategoría',
      value: activeData.subcategoria ?? 'No especificada',
    },
    {
      label: 'País de origen',
      value: activeData.pais_origen ?? 'No especificado',
    },
    {
      label: 'Añejamiento',
      value:
        activeData.anejo_anos !== null && activeData.anejo_anos !== undefined
          ? `${activeData.anejo_anos} años`
          : 'Sin añejamiento declarado',
    },
    {
      label: 'Grado alcohólico',
      value:
        detalle?.grado_alcoholico !== null && detalle?.grado_alcoholico !== undefined
          ? `${detalle.grado_alcoholico.toFixed(1)}% Alc. Vol.`
          : loadingDetalle
            ? 'Cargando...'
            : 'No especificado',
    },
    {
      label: 'Detalle de empaque',
      value:
        detalle?.detalle_empaque ??
        (loadingDetalle ? 'Cargando...' : 'Presentación estándar'),
    },
    {
      label: 'Estado fiscal',
      value: formatEstadoFiscal(activeData.estado_fiscal),
    },
    {
      label: 'Stock disponible',
      value: `${activeData.stock_actual} ${activeData.stock_actual === 1 ? 'unidad' : 'unidades'}`,
    },
    {
      label: 'Presentación',
      value: `${activeData.presentacion} (${activeData.volumen_ml} ml)`,
    },
  ]

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-product-title"
    >
      <div
        className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar detalle"
          className="absolute right-4 top-4 rounded-lg border border-slate-800 bg-slate-950/70 p-2 text-slate-400 transition hover:border-slate-700 hover:text-slate-100 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="grid gap-6 border-b border-slate-800 pb-5 pr-10 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] sm:items-center">
          {activeData.imagen_url ? (
            <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-800 bg-slate-950 p-4 sm:h-80">
              <img
                src={activeData.imagen_url}
                alt={activeData.producto}
                className="h-full w-full object-contain"
              />
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400 sm:h-80">
              <Wine className="h-20 w-20" />
            </div>
          )}

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                {activeData.marca}
              </span>
              <span className="text-slate-600">•</span>
              <span className="text-xs text-slate-400">{activeData.categoria}</span>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${stockBadge.className}`}
              >
                {stockBadge.label}
              </span>
            </div>

            <h2
              id="modal-product-title"
              className="text-xl font-bold text-slate-100 sm:text-2xl"
            >
              {activeData.producto}
            </h2>

            {activeData.sku && (
              <p className="text-xs text-slate-500">SKU: {activeData.sku}</p>
            )}
          </div>
        </div>

        {/* Atributos técnicos */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {specs.map((spec) => (
            <div
              key={spec.label}
              className="rounded-xl border border-slate-800/80 bg-slate-950/60 px-3.5 py-2.5"
            >
              <p className="text-[11px] uppercase tracking-wider text-slate-500">
                {spec.label}
              </p>
              <p className="mt-0.5 text-sm font-medium text-slate-200">
                {spec.value}
              </p>
            </div>
          ))}
        </div>

        {/* Footer de precio y control de carrito */}
        <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-950/80 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs text-slate-400">Precio público</p>
            <ProductPrice
              originalPrice={activeData.precio_original}
              currentPrice={activeData.precio_publico}
              discountPercent={activeData.descuento_porcentaje}
              variant="detail"
            />
            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Límite por disponibilidad: {activeData.stock_actual}{' '}
              {activeData.stock_actual === 1 ? 'botella' : 'botellas'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {inCartQuantity > 0 ? (
              <>
                <div className="inline-flex items-center rounded-xl border border-slate-700 bg-slate-900">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateQuantity(activeData.inventario_id, inCartQuantity - 1)
                    }
                    aria-label="Restar unidad"
                    className="p-2.5 text-slate-300 transition hover:text-amber-400 cursor-pointer"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="min-w-8 text-center text-sm font-semibold text-slate-100">
                    {inCartQuantity}
                  </span>
                  <button
                    type="button"
                    disabled={reachedLimit}
                    onClick={() => onAdd(activeData)}
                    aria-label="Sumar unidad"
                    className={`p-2.5 transition ${
                      reachedLimit
                        ? 'text-slate-600 cursor-not-allowed'
                        : 'text-slate-300 hover:text-amber-400 cursor-pointer'
                    }`}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onRemove(activeData.inventario_id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                  Quitar del carrito
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={isOutOfStock}
                onClick={() => onAdd(activeData)}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition sm:w-auto ${
                  isOutOfStock
                    ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    : 'bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer'
                }`}
              >
                <Plus className="h-4 w-4" />
                {isOutOfStock ? 'Producto agotado' : 'Añadir al carrito'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
