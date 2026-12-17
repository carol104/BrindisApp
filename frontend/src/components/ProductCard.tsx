import { useState } from 'react'
import { Check, Plus, Wine } from 'lucide-react'
import { ProductPrice } from './ProductPrice'
import type { Producto } from '../types/catalogo'
import {
  formatEstadoFiscal,
  getStockBadgeInfo,
} from '../utils/format'

interface ProductCardProps {
  producto: Producto
  inCartQuantity: number
  onSelect: (producto: Producto) => void
  onQuickAdd: (producto: Producto) => void
}

export function ProductCard({
  producto,
  inCartQuantity,
  onSelect,
  onQuickAdd,
}: ProductCardProps) {
  const [imgFailed, setImgFailed] = useState(false)
  const stockBadge = getStockBadgeInfo(producto.stock_actual)
  const isOutOfStock = producto.stock_actual <= 0
  const reachedStockLimit = inCartQuantity >= producto.stock_actual
  const showImage = Boolean(producto.imagen_url) && !imgFailed

  return (
    <article
      onClick={() => onSelect(producto)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect(producto)
        }
      }}
      tabIndex={0}
      role="button"
      aria-label={`Ver detalle de ${producto.producto}`}
      className="group flex flex-col justify-between rounded-2xl border border-slate-800/90 bg-slate-900/70 p-5 text-left transition duration-200 hover:-translate-y-0.5 hover:border-amber-500/40 hover:bg-slate-900 hover:shadow-xl hover:shadow-black/30 focus:outline-none focus:ring-2 focus:ring-amber-500/50 cursor-pointer"
    >
      <div>
        {/* Badges superiores */}
        <div className="mb-4 flex items-start justify-between gap-2">
          <span className="inline-flex items-center rounded-md border border-slate-700/70 bg-slate-800/80 px-2 py-0.5 text-[11px] font-medium text-slate-300">
            {producto.categoria}
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${stockBadge.className}`}
          >
            {stockBadge.label}
          </span>
        </div>

        {/* Imagen de botella */}
        <div className="mb-4 flex items-center gap-3.5 rounded-xl border border-slate-800/80 bg-gradient-to-br from-slate-950 to-slate-900/80 p-3">
          {showImage ? (
            <img
              src={producto.imagen_url ?? undefined}
              alt={producto.producto}
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="h-24 w-18 shrink-0 rounded-lg border border-slate-800/80 bg-slate-950 object-contain p-1 transition duration-200 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-24 w-18 shrink-0 items-center justify-center rounded-lg border border-amber-500/20 bg-amber-500/10 text-amber-400">
              <Wine className="h-6 w-6" />
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-xs font-medium uppercase tracking-wider text-amber-400/90">
              {producto.marca}
            </p>
            <p className="mt-0.5 text-xs text-slate-400">
              {producto.presentacion}
              {producto.anejo_anos ? ` · ${producto.anejo_anos} años` : ''}
            </p>
            {producto.sku && (
              <p className="mt-1 text-[11px] text-slate-500">{producto.sku}</p>
            )}
          </div>
        </div>

        {/* Título y control fiscal */}
        <h2 className="line-clamp-2 text-base font-semibold leading-snug text-slate-100 transition group-hover:text-amber-300">
          {producto.producto}
        </h2>
        <p className="mt-1.5 text-xs text-slate-400">
          {formatEstadoFiscal(producto.estado_fiscal)}
        </p>
      </div>

      {/* Footer de precio y acción rápida */}
      <div className="mt-5 flex items-end justify-between border-t border-slate-800/80 pt-4">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-slate-500">
            Precio
          </p>
          <ProductPrice
            originalPrice={producto.precio_original}
            currentPrice={producto.precio_publico}
            discountPercent={producto.descuento_porcentaje}
            variant="card"
          />
        </div>

        <button
          type="button"
          disabled={isOutOfStock || reachedStockLimit}
          onClick={(e) => {
            e.stopPropagation()
            onQuickAdd(producto)
          }}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
            isOutOfStock || reachedStockLimit
              ? 'border border-slate-800 bg-slate-800/60 text-slate-500 cursor-not-allowed'
              : 'bg-amber-500 text-slate-950 hover:bg-amber-400 active:scale-95'
          }`}
        >
          {isOutOfStock ? (
            'Sin stock'
          ) : reachedStockLimit ? (
            <>
              <Check className="h-3.5 w-3.5" />
              En carrito ({inCartQuantity})
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              Agregar
            </>
          )}
        </button>
      </div>
    </article>
  )
}
