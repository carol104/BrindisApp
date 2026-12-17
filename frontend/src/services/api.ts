import axios from 'axios'
import type {
  Filtros,
  Producto,
  ProductoDetalle,
  ProductoQueryParams,
} from '../types/catalogo'

const rawApiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim()
const API_BASE_URL = (rawApiUrl && rawApiUrl.length > 0 ? rawApiUrl : 'http://localhost:8003').replace(/\/+$/, '')

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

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
  return data
}

export async function fetchProductoDetalle(inventarioId: string): Promise<ProductoDetalle> {
  const { data } = await apiClient.get<ProductoDetalle>(`/api/productos/${inventarioId}`)
  return data
}

export async function fetchFiltros(): Promise<Filtros> {
  const { data } = await apiClient.get<Filtros>('/api/filtros')
  return data
}
