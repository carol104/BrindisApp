export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('es-EC', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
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
