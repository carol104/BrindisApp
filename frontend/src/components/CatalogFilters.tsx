import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react'
import type { Filtros } from '../types/catalogo'

interface CatalogFiltersProps {
  search: string
  selectedCategoria: string
  selectedMarca: string
  filtros: Filtros
  totalResultados: number
  isLoading: boolean
  onSearchChange: (value: string) => void
  onCategoriaChange: (value: string) => void
  onMarcaChange: (value: string) => void
  onReset: () => void
}

export function CatalogFilters({
  search,
  selectedCategoria,
  selectedMarca,
  filtros,
  totalResultados,
  isLoading,
  onSearchChange,
  onCategoriaChange,
  onMarcaChange,
  onReset,
}: CatalogFiltersProps) {
  const hasActiveFilters = Boolean(search.trim() || selectedCategoria || selectedMarca)

  return (
    <section className="space-y-4 rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4 sm:p-5">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        {/* Buscador */}
        <div className="relative md:col-span-7">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar whisky, espumante, marca o SKU..."
            className="w-full rounded-xl border border-slate-800 bg-slate-950/90 py-2.5 pl-10 pr-9 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-amber-500/60 focus:ring-2 focus:ring-amber-500/20"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Selector de Marca */}
        <div className="relative md:col-span-5">
          <SlidersHorizontal className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <select
            value={selectedMarca}
            onChange={(e) => onMarcaChange(e.target.value)}
            aria-label="Filtrar por marca"
            className="w-full appearance-none rounded-xl border border-slate-800 bg-slate-950/90 py-2.5 pl-10 pr-8 text-sm text-slate-100 outline-none transition focus:border-amber-500/60 focus:ring-2 focus:ring-amber-500/20 cursor-pointer"
          >
            <option value="">Todas las marcas</option>
            {filtros.marcas.map((marca) => (
              <option key={marca} value={marca}>
                {marca}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Categorías y estado */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onCategoriaChange('')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              selectedCategoria === ''
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'border border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700 hover:text-slate-100'
            }`}
          >
            Todas
          </button>
          {filtros.categorias.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() =>
                onCategoriaChange(selectedCategoria === cat ? '' : cat)
              }
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                selectedCategoria === cat
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'border border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700 hover:text-slate-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span>
            {isLoading
              ? 'Actualizando catálogo...'
              : `${totalResultados} ${totalResultados === 1 ? 'botella encontrada' : 'botellas encontradas'}`}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 px-2.5 py-1 text-slate-300 transition hover:border-amber-500/40 hover:text-amber-300 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Limpiar
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
