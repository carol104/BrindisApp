import axios from 'axios'
import type {
  AdminCatalogoOpciones,
  AdminCategoria,
  AdminProducto,
  AdminProductoInput,
  EstadoPedido,
  EstadoPedidoAdmin,
  Filtros,
  Pedido,
  PedidoCreatePayload,
  PedidoUpdatePayload,
  Producto,
  ProductoDetalle,
  ProductoQueryParams,
} from '../types/catalogo'
import {
  calculateDiscountedPrice,
  DEFAULT_PRODUCT_DISCOUNT_PERCENTAGE,
} from '../utils/format'
import { getCustomerId } from '../utils/customerIdentity'

function resolveApiBaseUrl(rawUrl: string | undefined): string {
  const trimmed = rawUrl?.trim()
  if (!trimmed) {
    return import.meta.env.DEV ? 'http://localhost:8003' : ''
  }
  const withScheme =
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/')
      ? trimmed
      : `https://${trimmed}`

  return withScheme.replace(/\/+$/, '')
}

const API_BASE_URL = resolveApiBaseUrl(
  import.meta.env.VITE_API_URL as string | undefined,
)

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

apiClient.interceptors.request.use((config) => {
  config.headers.set('X-Customer-Id', getCustomerId())
  return config
})

function normalizeProductPricing<T extends Producto>(product: T): T {
  if (!Number.isFinite(product.precio_publico) || product.precio_publico < 0) {
    throw new Error(`Precio inválido para el producto ${product.inventario_id}.`)
  }

  const hasPricingMetadata =
    Number.isFinite(product.precio_original) &&
    (product.precio_original > 0 || product.precio_publico === 0) &&
    Number.isInteger(product.descuento_porcentaje) &&
    product.descuento_porcentaje >= 0 &&
    product.descuento_porcentaje <= 100
  const originalPrice = hasPricingMetadata
    ? product.precio_original
    : product.precio_publico
  const discountPercent = hasPricingMetadata
    ? product.descuento_porcentaje
    : DEFAULT_PRODUCT_DISCOUNT_PERCENTAGE

  return {
    ...product,
    precio_original: originalPrice,
    descuento_porcentaje: discountPercent,
    precio_publico: calculateDiscountedPrice(originalPrice, discountPercent),
  }
}

export async function fetchProductos(params: ProductoQueryParams = {}): Promise<Producto[]> {
  const query: Record<string, string> = {}
  if (params.q && params.q.trim()) {
    query.q = params.q.trim()
  }
  if (params.categoria && params.categoria.trim()) {
    query.categoria = params.categoria.trim()
  }
  if (params.marca && params.marca.trim()) {
    query.marca = params.marca.trim()
  }

  const { data } = await apiClient.get<Producto[]>('/api/productos', { params: query })
  return data.map(normalizeProductPricing)
}

export async function fetchProductoDetalle(inventarioId: string): Promise<ProductoDetalle> {
  const { data } = await apiClient.get<ProductoDetalle>(`/api/productos/${inventarioId}`)
  return normalizeProductPricing(data)
}

export async function fetchFiltros(): Promise<Filtros> {
  const { data } = await apiClient.get<Filtros>('/api/filtros')
  return data
}

export async function createPedido(payload: PedidoCreatePayload): Promise<Pedido> {
  const { data } = await apiClient.post<Pedido>('/api/pedidos', payload)
  return data
}

export async function fetchMisPedidos(): Promise<Pedido[]> {
  const { data } = await apiClient.get<Pedido[]>('/api/pedidos/mis-pedidos')
  return data
}

export async function updateMiPedido(
  pedidoId: string,
  payload: PedidoUpdatePayload,
): Promise<Pedido> {
  const { data } = await apiClient.put<Pedido>(
    `/api/pedidos/${pedidoId}`,
    payload,
  )
  return data
}

export async function cancelMiPedido(pedidoId: string): Promise<Pedido> {
  const { data } = await apiClient.delete<Pedido>(`/api/pedidos/${pedidoId}`)
  return data
}

export interface AdminLoginPayload {
  username: string
  password: string
}

export interface AdminLoginResponse {
  access_token: string
  token_type: 'bearer'
  expires_in: number
}

export async function loginAdmin(
  payload: AdminLoginPayload,
): Promise<AdminLoginResponse> {
  const { data } = await apiClient.post<AdminLoginResponse>(
    '/api/admin/login',
    payload,
  )
  return data
}

export async function fetchPedidos(
  estado: EstadoPedido | undefined,
  token: string,
): Promise<Pedido[]> {
  const params = estado ? { estado } : undefined
  const { data } = await apiClient.get<Pedido[]>('/api/pedidos', {
    params,
    headers: { Authorization: `Bearer ${token}` },
  })
  return data
}

export async function updatePedidoEstado(
  pedidoId: string,
  estado: EstadoPedidoAdmin,
  token: string,
): Promise<Pedido> {
  const { data } = await apiClient.patch<Pedido>(`/api/pedidos/${pedidoId}/estado`, {
    estado,
  }, {
    headers: { Authorization: `Bearer ${token}` },
  })
  return data
}

export async function fetchAdminCatalogOptions(
  token: string,
): Promise<AdminCatalogoOpciones> {
  const { data } = await apiClient.get<AdminCatalogoOpciones>(
    '/api/admin/catalogo/opciones',
    { headers: { Authorization: `Bearer ${token}` } },
  )
  return data
}

export async function fetchAdminCategories(token: string): Promise<AdminCategoria[]> {
  const { data } = await apiClient.get<AdminCategoria[]>('/api/admin/categorias', {
    headers: { Authorization: `Bearer ${token}` },
  })
  return data
}

export async function createAdminCategory(
  payload: Pick<AdminCategoria, 'nombre' | 'descripcion'>,
  token: string,
): Promise<AdminCategoria> {
  const { data } = await apiClient.post<AdminCategoria>(
    '/api/admin/categorias',
    payload,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  return data
}

export async function updateAdminCategory(
  categoryId: number,
  payload: Pick<AdminCategoria, 'nombre' | 'descripcion' | 'activo'>,
  token: string,
): Promise<AdminCategoria> {
  const { data } = await apiClient.put<AdminCategoria>(
    `/api/admin/categorias/${categoryId}`,
    payload,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  return data
}

export async function fetchAdminProducts(token: string): Promise<AdminProducto[]> {
  const { data } = await apiClient.get<AdminProducto[]>('/api/admin/productos', {
    headers: { Authorization: `Bearer ${token}` },
  })
  return data
}

export async function createAdminProduct(
  payload: AdminProductoInput,
  token: string,
): Promise<AdminProducto> {
  const { data } = await apiClient.post<AdminProducto>(
    '/api/admin/productos',
    payload,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  return data
}

export async function updateAdminProduct(
  inventoryId: string,
  payload: AdminProductoInput,
  token: string,
): Promise<AdminProducto> {
  const { data } = await apiClient.put<AdminProducto>(
    `/api/admin/productos/${inventoryId}`,
    payload,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  return data
}
