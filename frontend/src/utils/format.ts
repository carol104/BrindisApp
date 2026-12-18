export const DEFAULT_PRODUCT_DISCOUNT_PERCENTAGE = 30

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('es-EC', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}

export function calculateDiscountedPrice(
  originalPrice: number,
  discountPercent: number,
): number {
  if (
    !Number.isFinite(originalPrice) ||
    originalPrice < 0 ||
    !Number.isInteger(discountPercent) ||
    discountPercent < 0 ||
    discountPercent > 100
  ) {
    throw new RangeError('Precio o porcentaje de descuento inválido.')
  }

  const originalPriceInCents = Math.round(originalPrice * 100)
  return Math.round((originalPriceInCents * (100 - discountPercent)) / 100) / 100
}

const FISCAL_LABELS: Record<string, string> = {
  TIMBRE_SENAE: 'Timbre SENAE',
  TIMBRE_SRI_SIMAR: 'Timbre SRI SIMAR',
  CONTROL_ECUADOR: 'Control Ecuador',
  SIN_TIMBRE_DUTY_FREE: 'Sin timbre (Duty Free)',
  NO_APLICA: 'Importado / Estándar',
}

export function formatEstadoFiscal(estado: string): string {
  return FISCAL_LABELS[estado] ?? estado.replaceAll('_', ' ')
}

export function getStockBadgeInfo(stock: number): {
  label: string
  className: string
} {
  if (stock <= 0) {
    return {
      label: 'Agotado',
      className: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    }
  }
  if (stock === 1) {
    return {
      label: 'Última unidad',
      className: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    }
  }
  return {
    label: `Stock: ${stock}`,
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  }
}
