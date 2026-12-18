import { useEffect, useState, type FormEvent } from 'react'
import axios from 'axios'
import { Archive, Check, Edit3, PackagePlus, Plus, RefreshCw, Save } from 'lucide-react'
import {
  createAdminCategory,
  createAdminProduct,
  fetchAdminCatalogOptions,
  fetchAdminProducts,
  updateAdminCategory,
  updateAdminProduct,
} from '../services/api'
import type {
  AdminCatalogoOpciones,
  AdminCategoria,
  AdminProducto,
  AdminProductoInput,
} from '../types/catalogo'
import { calculateDiscountedPrice, formatCurrency } from '../utils/format'

type CatalogSection = 'productos' | 'categorias'

const fieldClass =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-500'
const labelClass = 'block space-y-1 text-xs font-medium text-slate-400'

function blankProduct(options: AdminCatalogoOpciones | null): AdminProductoInput {
  return {
    sku: '',
    producto: '',
    categoria_id: options?.categorias.find((item) => item.activo)?.id ?? 0,
    subcategoria_id: null,
    marca_id: options?.marcas[0]?.id ?? 0,
    presentacion_id: options?.presentaciones[0]?.id ?? 0,
    anejo_anos: null,
    grado_alcoholico: null,
    es_pack: false,
    detalle_empaque: null,
    imagen_url: null,
    estado_fiscal: 'NO_APLICA',
    ubicacion: 'Bodega Principal',
    stock_actual: 0,
    stock_minimo: 1,
    costo_compra_unitario: 0,
    precio_referencia_tienda: null,
    precio_reventa_min: 0,
    precio_reventa_max: 0,
    precio_venta_fijo: null,
    notas: null,
    activo: true,
  }
}

function productToInput(product: AdminProducto): AdminProductoInput {
  return {
    sku: product.sku,
    producto: product.producto,
    categoria_id: product.categoria_id,
    subcategoria_id: product.subcategoria_id,
    marca_id: product.marca_id,
    presentacion_id: product.presentacion_id,
    anejo_anos: product.anejo_anos,
    grado_alcoholico: product.grado_alcoholico,
    es_pack: product.es_pack,
    detalle_empaque: product.detalle_empaque,
    imagen_url: product.imagen_url,
    estado_fiscal: product.estado_fiscal,
    ubicacion: product.ubicacion,
    stock_actual: product.stock_actual,
    stock_minimo: product.stock_minimo,
    costo_compra_unitario: product.costo_compra_unitario,
    precio_referencia_tienda: product.precio_referencia_tienda,
    precio_reventa_min: product.precio_reventa_min,
    precio_reventa_max: product.precio_reventa_max,
    precio_venta_fijo: product.precio_venta_fijo,
    notas: product.notas,
    activo: product.activo,
  }
}

function requestError(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ detail?: string }>(error)) {
    return error.response?.data?.detail ?? fallback
  }
  return fallback
}

interface AdminCatalogViewProps {
  token: string
}

export function AdminCatalogView({ token }: AdminCatalogViewProps) {
  const [section, setSection] = useState<CatalogSection>('productos')
  const [reloadTick, setReloadTick] = useState(0)
  const queryKey = `${token}::${reloadTick}`
  const [catalogState, setCatalogState] = useState<{
    resolvedKey: string | null
    options: AdminCatalogoOpciones | null
    products: AdminProducto[]
    error: string | null
  }>({ resolvedKey: null, options: null, products: [], error: null })
  const isLoading = catalogState.resolvedKey !== queryKey
  const { options, products, error: loadError } = catalogState

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchAdminCatalogOptions(token), fetchAdminProducts(token)])
      .then(([catalogOptions, catalogProducts]) => {
        if (cancelled) return
        setCatalogState({
          resolvedKey: queryKey,
          options: catalogOptions,
          products: catalogProducts,
          error: null,
        })
      })
      .catch(() => {
        if (!cancelled) {
          setCatalogState((current) => ({
            ...current,
            resolvedKey: queryKey,
            error: 'No se pudo cargar el catálogo de administración.',
          }))
        }
      })
    return () => {
      cancelled = true
    }
  }, [queryKey, token])

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-100">Catálogo</h2>
        <p className="mt-1 text-sm text-slate-400">
          Administra productos, precios, existencias y categorías.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['productos', 'categorias'] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setSection(item)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold capitalize transition ${
              section === item
                ? 'bg-amber-500 text-slate-950'
                : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
            }`}
          >
            {item}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setReloadTick((tick) => tick + 1)}
          disabled={isLoading}
          className="ml-auto inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:text-amber-300 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {loadError && (
        <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
          {loadError}
        </p>
      )}

      {isLoading && !options ? (
        <div className="h-48 animate-pulse rounded-xl border border-slate-800 bg-slate-900/50" />
      ) : options ? (
        section === 'productos' ? (
          <ProductsManager
            token={token}
            options={options}
            products={products}
            onSaved={() => setReloadTick((tick) => tick + 1)}
          />
        ) : (
          <CategoriesManager
            token={token}
            categories={options.categorias}
            onSaved={() => setReloadTick((tick) => tick + 1)}
          />
        )
      ) : null}
    </section>
  )
}

interface ProductsManagerProps {
  token: string
  options: AdminCatalogoOpciones
  products: AdminProducto[]
  onSaved: () => void
}

function ProductsManager({
  token,
  options,
  products,
  onSaved,
}: ProductsManagerProps) {
  const [editing, setEditing] = useState<AdminProducto | null>(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [form, setForm] = useState<AdminProductoInput>(() => blankProduct(options))
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const beginCreate = () => {
    setEditing(null)
    setForm(blankProduct(options))
    setError(null)
    setIsFormOpen(true)
  }

  const beginEdit = (product: AdminProducto) => {
    setEditing(product)
    setForm(productToInput(product))
    setError(null)
    setIsFormOpen(true)
  }

  const updateField = <K extends keyof AdminProductoInput>(
    key: K,
    value: AdminProductoInput[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }))
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSubmitting) return
    setIsSubmitting(true)
    setError(null)
    try {
      if (editing) {
        await updateAdminProduct(editing.inventario_id, form, token)
      } else {
        await createAdminProduct(form, token)
      }
      setEditing(null)
      setIsFormOpen(false)
      setForm(blankProduct(options))
      onSaved()
    } catch (saveError) {
      setError(requestError(saveError, 'No se pudo guardar el producto.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const productActiveCategories = options.categorias.filter(
    (item) => item.activo || item.id === form.categoria_id,
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-400">
          {products.length} {products.length === 1 ? 'producto' : 'productos'} registrados
        </p>
        <button
          type="button"
          onClick={beginCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
        >
          <PackagePlus className="h-4 w-4" />
          Nuevo producto
        </button>
      </div>

      {(isFormOpen || error) && (
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="space-y-4 rounded-xl border border-amber-500/20 bg-slate-900/80 p-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-100">
              {editing ? 'Editar producto' : 'Crear producto'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setEditing(null)
                setError(null)
                setIsFormOpen(false)
              }}
              className="text-xs text-slate-400 hover:text-slate-100"
            >
              Cerrar
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className={labelClass}>
              Nombre *
              <input
                required
                maxLength={180}
                value={form.producto}
                onChange={(event) => updateField('producto', event.target.value)}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              SKU
              <input
                maxLength={50}
                value={form.sku ?? ''}
                onChange={(event) => updateField('sku', event.target.value || null)}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Categoría *
              <select
                required
                value={form.categoria_id || ''}
                onChange={(event) => {
                  updateField('categoria_id', Number(event.target.value))
                  updateField('subcategoria_id', null)
                }}
                className={fieldClass}
              >
                <option value="" disabled>Selecciona categoría</option>
                {productActiveCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.nombre}{category.activo ? '' : ' (inactiva)'}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Marca *
              <select
                required
                value={form.marca_id || ''}
                onChange={(event) => updateField('marca_id', Number(event.target.value))}
                className={fieldClass}
              >
                <option value="" disabled>Selecciona marca</option>
                {options.marcas.map((brand) => (
                  <option key={brand.id} value={brand.id}>{brand.nombre}</option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Presentación *
              <select
                required
                value={form.presentacion_id || ''}
                onChange={(event) => updateField('presentacion_id', Number(event.target.value))}
                className={fieldClass}
              >
                <option value="" disabled>Selecciona presentación</option>
                {options.presentaciones.map((presentation) => (
                  <option key={presentation.id} value={presentation.id}>
                    {presentation.etiqueta}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Años de añejamiento
              <input
                type="number"
                min="0"
                value={form.anejo_anos ?? ''}
                onChange={(event) =>
                  updateField('anejo_anos', event.target.value ? Number(event.target.value) : null)
                }
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Grado alcohólico (%)
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={form.grado_alcoholico ?? ''}
                onChange={(event) =>
                  updateField(
                    'grado_alcoholico',
                    event.target.value ? Number(event.target.value) : null,
                  )
                }
                className={fieldClass}
              />
            </label>
            <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={form.es_pack}
                onChange={(event) => updateField('es_pack', event.target.checked)}
                className="accent-amber-500"
              />
              Es pack
            </label>
            <label className={labelClass}>
              Estado fiscal *
              <select
                value={form.estado_fiscal}
                onChange={(event) => updateField('estado_fiscal', event.target.value)}
                className={fieldClass}
              >
                {[
                  'NO_APLICA',
                  'TIMBRE_SENAE',
                  'TIMBRE_SRI_SIMAR',
                  'CONTROL_ECUADOR',
                  'SIN_TIMBRE_DUTY_FREE',
                ].map((state) => <option key={state} value={state}>{state}</option>)}
              </select>
            </label>
            <label className={labelClass}>
              Stock actual *
              <input
                required
                type="number"
                min="0"
                step="1"
                value={form.stock_actual}
                onChange={(event) => updateField('stock_actual', Number(event.target.value))}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Stock mínimo
              <input
                type="number"
                min="0"
                step="1"
                value={form.stock_minimo}
                onChange={(event) => updateField('stock_minimo', Number(event.target.value))}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Precio de venta fijo
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.precio_venta_fijo ?? ''}
                onChange={(event) =>
                  updateField(
                    'precio_venta_fijo',
                    event.target.value ? Number(event.target.value) : null,
                  )
                }
                className={fieldClass}
              />
              {form.precio_venta_fijo !== null && (
                <span className="text-[11px] text-emerald-300">
                  Final con 30%: {formatCurrency(calculateDiscountedPrice(form.precio_venta_fijo, 30))}
                </span>
              )}
            </label>
            <label className={labelClass}>
              Precio mínimo *
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={form.precio_reventa_min}
                onChange={(event) => updateField('precio_reventa_min', Number(event.target.value))}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Precio máximo *
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={form.precio_reventa_max}
                onChange={(event) => updateField('precio_reventa_max', Number(event.target.value))}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Costo de compra *
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={form.costo_compra_unitario}
                onChange={(event) => updateField('costo_compra_unitario', Number(event.target.value))}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Precio referencia
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.precio_referencia_tienda ?? ''}
                onChange={(event) =>
                  updateField(
                    'precio_referencia_tienda',
                    event.target.value ? Number(event.target.value) : null,
                  )
                }
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Ubicación
              <input
                value={form.ubicacion ?? ''}
                onChange={(event) => updateField('ubicacion', event.target.value || null)}
                className={fieldClass}
              />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              URL de imagen
              <input
                value={form.imagen_url ?? ''}
                onChange={(event) => updateField('imagen_url', event.target.value || null)}
                className={fieldClass}
              />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              Detalle / empaque
              <input
                value={form.detalle_empaque ?? ''}
                onChange={(event) => updateField('detalle_empaque', event.target.value || null)}
                className={fieldClass}
              />
            </label>
            <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={form.activo}
                onChange={(event) => updateField('activo', event.target.checked)}
                className="accent-amber-500"
              />
              Producto activo en catálogo
            </label>
          </div>

          {error && (
            <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setEditing(null)
                setError(null)
                setIsFormOpen(false)
              }}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !options.marcas.length || !options.presentaciones.length || !productActiveCategories.length}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {isSubmitting ? 'Guardando...' : 'Guardar producto'}
            </button>
          </div>
        </form>
      )}

      <div className="space-y-2">
        {products.map((product) => (
          <article
            key={product.inventario_id}
            className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate font-semibold text-slate-100">{product.producto}</h3>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  product.activo
                    ? 'bg-emerald-500/10 text-emerald-300'
                    : 'bg-slate-800 text-slate-400'
                }`}>
                  {product.activo ? 'Activo' : 'Archivado'}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {product.categoria} · {product.marca} · {product.presentacion}
                {product.sku ? ` · ${product.sku}` : ''}
              </p>
              <p className="mt-1 text-xs text-slate-300">
                Stock {product.stock_actual} · Precio base{' '}
                {formatCurrency(product.precio_venta_fijo ?? product.precio_reventa_min)} · Final 30%{' '}
                {formatCurrency(
                  calculateDiscountedPrice(
                    product.precio_venta_fijo ?? product.precio_reventa_min,
                    30,
                  ),
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => beginEdit(product)}
              className="inline-flex shrink-0 items-center gap-2 self-start rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-200 hover:border-amber-500/50 hover:text-amber-300 sm:self-center"
            >
              {product.activo ? <Edit3 className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
              {product.activo ? 'Editar' : 'Reactivar / editar'}
            </button>
          </article>
        ))}
      </div>
    </div>
  )
}

interface CategoriesManagerProps {
  token: string
  categories: AdminCategoria[]
  onSaved: () => void
}

function CategoriesManager({ token, categories, onSaved }: CategoriesManagerProps) {
  const [newName, setNewName] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editActive, setEditActive] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setIsSubmitting(true)
    setError(null)
    try {
      await createAdminCategory(
        { nombre: newName.trim(), descripcion: newDescription.trim() || null },
        token,
      )
      setNewName('')
      setNewDescription('')
      onSaved()
    } catch (saveError) {
      setError(requestError(saveError, 'No se pudo crear la categoría.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleUpdate = async (category: AdminCategoria) => {
    setIsSubmitting(true)
    setError(null)
    try {
      await updateAdminCategory(
        category.id,
        {
          nombre: editName.trim(),
          descripcion: editDescription.trim() || null,
          activo: editActive,
        },
        token,
      )
      setEditingId(null)
      onSaved()
    } catch (saveError) {
      setError(requestError(saveError, 'No se pudo actualizar la categoría.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={(event) => void handleCreate(event)}
        className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4 sm:grid-cols-[1fr_2fr_auto]"
      >
        <label className={labelClass}>
          Nueva categoría *
          <input
            required
            maxLength={80}
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            className={fieldClass}
          />
        </label>
        <label className={labelClass}>
          Descripción
          <input
            value={newDescription}
            onChange={(event) => setNewDescription(event.target.value)}
            className={fieldClass}
          />
        </label>
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center justify-center gap-2 self-end rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Añadir
        </button>
      </form>

      {error && (
        <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
          {error}
        </p>
      )}

      <div className="space-y-2">
        {categories.map((category) => (
          <article
            key={category.id}
            className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            {editingId === category.id ? (
              <div className="grid flex-1 gap-2 sm:grid-cols-2">
                <input
                  aria-label="Nombre de categoría"
                  maxLength={80}
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  className={fieldClass}
                />
                <label className="flex items-center gap-2 text-xs text-slate-300 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={editActive}
                    onChange={(event) => setEditActive(event.target.checked)}
                    className="accent-amber-500"
                  />
                  Categoría activa para el catálogo
                </label>
                <input
                  aria-label="Descripción de categoría"
                  value={editDescription}
                  onChange={(event) => setEditDescription(event.target.value)}
                  className={fieldClass}
                />
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-slate-100">{category.nombre}</h3>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    category.activo
                      ? 'bg-emerald-500/10 text-emerald-300'
                      : 'bg-slate-800 text-slate-400'
                  }`}>
                    {category.activo ? 'Activa' : 'Inactiva'}
                  </span>
                </div>
                {category.descripcion && (
                  <p className="mt-1 text-xs text-slate-400">{category.descripcion}</p>
                )}
              </div>
            )}
            <div className="flex shrink-0 gap-2">
              {editingId === category.id ? (
                <>
                  <button
                    type="button"
                    disabled={isSubmitting || !editName.trim()}
                    onClick={() => void handleUpdate(category)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Guardar
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300"
                  >
                    Cancelar
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(category.id)
                    setEditName(category.nombre)
                    setEditDescription(category.descripcion ?? '')
                    setEditActive(category.activo)
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-200 hover:border-amber-500/50"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Editar
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
