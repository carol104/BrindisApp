import { useEffect, useState } from 'react'
import axios from 'axios'
import { AlertCircle, Wine } from 'lucide-react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AdminPage } from './components/AdminPage'
import { CartDrawer } from './components/CartDrawer'
import { CatalogFilters } from './components/CatalogFilters'
import { CustomerOrdersView } from './components/CustomerOrdersView'
import { Header } from './components/Header'
import { ProductCard } from './components/ProductCard'
import { ProductDetailModal } from './components/ProductDetailModal'
import { useCart } from './hooks/useCart'
import { createPedido, fetchFiltros, fetchProductos } from './services/api'
import type { Filtros, Pedido, Producto } from './types/catalogo'

function CatalogPage() {
  const [filtros, setFiltros] = useState<Filtros>({ categorias: [], marcas: [] })
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [selectedCategoria, setSelectedCategoria] = useState('')
  const [selectedMarca, setSelectedMarca] = useState('')
  const [selectedProducto, setSelectedProducto] = useState<Producto | null>(null)
  const [isCartOpen, setIsCartOpen] = useState(false)
  const [isOrdersOpen, setIsOrdersOpen] = useState(false)
  const [ordersRefreshVersion, setOrdersRefreshVersion] = useState(0)
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false)
  const [checkoutError, setCheckoutError] = useState<string | null>(null)
  const [lastOrder, setLastOrder] = useState<Pedido | null>(null)
  const [stockRefreshVersion, setStockRefreshVersion] = useState(0)

  const queryKey = `${debouncedSearch}::${selectedCategoria}::${selectedMarca}::${stockRefreshVersion}`
  const [catalogState, setCatalogState] = useState<{
    resolvedKey: string | null
    productos: Producto[]
    error: string | null
  }>({
    resolvedKey: null,
    productos: [],
    error: null,
  })

  const isLoading = catalogState.resolvedKey !== queryKey
  const productos = catalogState.productos
  const error = catalogState.error

  const {
    items: cartItems,
    totalItems,
    subtotal,
    addItem,
    updateQuantity,
    removeItem,
    syncProducts,
    clearCart,
    getItemQuantity,
  } = useCart()

  // Debounce del buscador para evitar ráfagas innecesarias de peticiones
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [search])

  // Cargar filtros disponibles al iniciar
  useEffect(() => {
    let cancelled = false
    fetchFiltros()
      .then((data) => {
        if (!cancelled) {
          setFiltros(data)
        }
      })
      .catch(() => {
        // Los errores principales se muestran en la carga del catálogo
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Cargar productos filtrados desde el backend
  useEffect(() => {
    let cancelled = false

    fetchProductos({
      q: debouncedSearch,
      categoria: selectedCategoria,
      marca: selectedMarca,
    })
      .then((data) => {
        if (!cancelled) {
          syncProducts(data)
          setCatalogState({
            resolvedKey: queryKey,
            productos: data,
            error: null,
          })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCatalogState((prev) => ({
            ...prev,
            resolvedKey: queryKey,
            error: 'No se pudo conectar con el catálogo. Verifica que el backend esté activo.',
          }))
        }
      })

    return () => {
      cancelled = true
    }
  }, [debouncedSearch, selectedCategoria, selectedMarca, queryKey, syncProducts])

  const handleResetFilters = () => {
    setSearch('')
    setDebouncedSearch('')
    setSelectedCategoria('')
    setSelectedMarca('')
  }

  const handleCheckout = async () => {
    if (cartItems.length === 0 || isSubmittingOrder) return
    setIsSubmittingOrder(true)
    setCheckoutError(null)
    try {
      const created = await createPedido({
        usuario_id: 1,
        items: cartItems.map((item) => ({
          inventario_id: item.producto.inventario_id,
          cantidad: item.cantidad,
        })),
      })
      setLastOrder(created)
      setOrdersRefreshVersion((version) => version + 1)
      clearCart()
      setStockRefreshVersion((version) => version + 1)
    } catch (checkoutRequestError) {
      const detail = axios.isAxiosError<{ detail?: string }>(checkoutRequestError)
        ? checkoutRequestError.response?.data?.detail
        : undefined
      setCheckoutError(
        detail ?? 'No se pudo enviar el pedido. Verifica el stock o la conexión.',
      )
      setStockRefreshVersion((version) => version + 1)
    } finally {
      setIsSubmittingOrder(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header
        totalItems={totalItems}
        onOpenOrders={() => setIsOrdersOpen(true)}
        onOpenCart={() => {
          setCheckoutError(null)
          setIsCartOpen(true)
        }}
      />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Catálogo de Licores
          </h2>
          <p className="text-sm text-slate-400">
            Selección curada de whiskies y espumantes con disponibilidad en tiempo real.
          </p>
        </div>

        <CatalogFilters
          search={search}
          selectedCategoria={selectedCategoria}
          selectedMarca={selectedMarca}
          filtros={filtros}
          totalResultados={productos.length}
          isLoading={isLoading}
          onSearchChange={setSearch}
          onCategoriaChange={setSelectedCategoria}
          onMarcaChange={setSelectedMarca}
          onReset={handleResetFilters}
        />

        {error && (
          <div className="flex items-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="h-72 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50 p-5"
              />
            ))}
          </div>
        ) : productos.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/40 px-6 py-16 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-800 bg-slate-950 text-slate-500">
              <Wine className="h-6 w-6" />
            </div>
            <p className="text-base font-medium text-slate-200">
              No hay botellas que coincidan con tu búsqueda
            </p>
            <p className="mt-1 text-sm text-slate-400">
              Prueba ajustando el texto o limpiando los filtros activos.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-4 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 cursor-pointer"
            >
              Ver todo el catálogo
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {productos.map((producto) => (
              <ProductCard
                key={producto.inventario_id}
                producto={producto}
                inCartQuantity={getItemQuantity(producto.inventario_id)}
                onSelect={setSelectedProducto}
                onQuickAdd={(item) => {
                  setLastOrder(null)
                  addItem(item, 1)
                }}
              />
            ))}
          </div>
        )}
      </main>

      {selectedProducto && (
        <ProductDetailModal
          key={selectedProducto.inventario_id}
          producto={selectedProducto}
          inCartQuantity={getItemQuantity(selectedProducto.inventario_id)}
          onProductsRefresh={syncProducts}
          onClose={() => setSelectedProducto(null)}
          onAdd={(item) => {
            setLastOrder(null)
            addItem(item, 1)
          }}
          onUpdateQuantity={updateQuantity}
          onRemove={removeItem}
        />
      )}

      <CartDrawer
        isOpen={isCartOpen}
        items={cartItems}
        subtotal={subtotal}
        totalItems={totalItems}
        isSubmitting={isSubmittingOrder}
        checkoutError={checkoutError}
        lastOrder={lastOrder}
        onClose={() => setIsCartOpen(false)}
        onUpdateQuantity={updateQuantity}
        onRemoveItem={removeItem}
        onClearCart={clearCart}
        onCheckout={() => void handleCheckout()}
      />
      <CustomerOrdersView
        isOpen={isOrdersOpen}
        refreshKey={ordersRefreshVersion}
        onClose={() => setIsOrdersOpen(false)}
      />
    </div>
  )
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<CatalogPage />} />
      <Route path="/admin" element={<AdminPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
