import {
  calculateDiscountedPrice,
  DEFAULT_PRODUCT_DISCOUNT_PERCENTAGE,
  formatCurrency,
} from '../utils/format'

type ProductPriceVariant = 'card' | 'detail' | 'compact'

interface ProductPriceProps {
  originalPrice: number
  currentPrice: number
  discountPercent: number
  variant: ProductPriceVariant
}

const variantClasses: Record<
  ProductPriceVariant,
  { label: string; original: string; current: string; discount: string }
> = {
  card: {
    label: 'text-[10px]',
    original: 'text-xs',
    current: 'text-lg',
    discount: 'text-[10px]',
  },
  detail: {
    label: 'text-xs',
    original: 'text-sm',
    current: 'text-2xl',
    discount: 'text-xs',
  },
  compact: {
    label: 'text-[10px]',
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
  const hasPricingMetadata =
    Number.isFinite(originalPrice) &&
    (originalPrice > 0 || currentPrice === 0) &&
    Number.isInteger(discountPercent) &&
    discountPercent >= 0 &&
    discountPercent <= 100
  const displayedOriginalPrice = hasPricingMetadata ? originalPrice : currentPrice
  const displayedDiscountPercent = hasPricingMetadata
    ? discountPercent
    : DEFAULT_PRODUCT_DISCOUNT_PERCENTAGE
  const finalPrice = calculateDiscountedPrice(
    displayedOriginalPrice,
    displayedDiscountPercent,
  )

  return (
    <div className="space-y-1">
      <p className="flex items-center gap-1.5">
        <span className={`${classes.label} text-slate-400`}>Precio original:</span>
        <s className={`${classes.original} text-slate-500`}>
          {formatCurrency(displayedOriginalPrice)}
        </s>
      </p>
      <p className="flex items-center gap-1.5">
        <span className={`${classes.label} text-slate-400`}>Descuento:</span>
        <span
          className={`${classes.discount} rounded-md bg-rose-500/15 px-1.5 py-0.5 font-semibold text-rose-300`}
        >
          {displayedDiscountPercent}%
        </span>
      </p>
      <p className="flex items-baseline gap-1.5">
        <span className={`${classes.label} text-slate-400`}>Precio final:</span>
        <span className={`${classes.current} font-bold tracking-tight text-amber-400`}>
          {formatCurrency(finalPrice)}
        </span>
      </p>
    </div>
  )
}
