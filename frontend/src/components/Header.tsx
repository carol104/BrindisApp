import { ClipboardList, ShoppingBag, Store, Wine } from 'lucide-react'

export type AppView = 'catalog' | 'admin'

interface HeaderProps {
  activeView: AppView
  totalItems: number
  onChangeView: (view: AppView) => void
  onOpenCart: () => void
}

export function Header({
  activeView,
  totalItems,
  onChangeView,
  onOpenCart,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <Wine className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-100 sm:text-xl">
              AppWhisky
            </h1>
            <p className="hidden text-xs text-slate-400 sm:block">
              Cava selecta &amp; destilados importados
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <nav
            aria-label="Navegación principal"
            className="inline-flex rounded-xl border border-slate-800 bg-slate-900/90 p-1"
          >
            <button
              type="button"
              onClick={() => onChangeView('catalog')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                activeView === 'catalog'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-slate-100'
              }`}
            >
              <Store className="h-3.5 w-3.5" />
              Catálogo
            </button>
            <button
              type="button"
              onClick={() => onChangeView('admin')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                activeView === 'admin'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-slate-100'
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" />
              Admin
            </button>
          </nav>

          <button
            type="button"
            onClick={onOpenCart}
            className="relative inline-flex items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-100 transition hover:border-amber-500/50 hover:bg-slate-800 cursor-pointer"
            aria-label="Abrir carrito"
          >
            <ShoppingBag className="h-4 w-4 text-amber-400" />
            <span className="hidden sm:inline">Carrito</span>
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 py-0.5 text-xs font-semibold text-slate-950">
              {totalItems}
            </span>
          </button>
        </div>
      </div>
    </header>
  )
}
