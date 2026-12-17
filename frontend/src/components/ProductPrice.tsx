import { formatCurrency } from '../utils/format'

type ProductPriceVariant = 'card' | 'detail' | 'compact'

interface ProductPriceProps {
  originalPrice: number
  currentPrice: number
  discountPercent: number
  variant: ProductPriceVariant
}

const variantClasses: Record<
  ProductPriceVariant,
  { original: string; current: string; discount: string }
> = {
  card: {
    original: 'text-xs',
    current: 'text-xl',
    discount: 'text-[10px]',
  },
  detail: {
    original: 'text-sm',
    current: 'text-2xl',
    discount: 'text-xs',
  },
  compact: {
    original: 'text-[11px]',
    current: 'text-xs',
    discount: 'text-[10px]',
  },
}

export function ProductPrice({
  originalPrice,
  currentPrice,
  discountPercent,
  variant,
}: ProductPriceProps) {
  const classes = variantClasses[variant]
  const hasDiscount =
    discountPercent > 0 &&
    Number.isFinite(originalPrice) &&
    originalPrice > currentPrice

  return (
    <div>
      {hasDiscount && (
        <div className="flex flex-wrap items-center gap-1.5">
          <s className={`${classes.original} text-slate-500`}>
            {formatCurrency(originalPrice)}
          </s>
          <span
            className={`${classes.discount} rounded-md bg-rose-500/15 px-1.5 py-0.5 font-semibold text-rose-300`}
          >
            -{discountPercent}%
          </span>
        </div>
      )}
      <p className={`${classes.current} font-bold tracking-tight text-amber-400`}>
        {formatCurrency(currentPrice)}
      </p>
    </div>
  )
}
