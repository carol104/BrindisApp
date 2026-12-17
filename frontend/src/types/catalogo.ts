export interface Producto {
  inventario_id: string
  producto_id: string
  sku: string | null
  producto: string
  categoria: string
  subcategoria: string | null
  marca: string
  pais_origen: string | null
  volumen_ml: number
  presentacion: string
  anejo_anos: number | null
  imagen_url: string | null
  estado_fiscal: string
  stock_actual: number
  precio_original: number
  descuento_porcentaje: number
  precio_publico: number
}

export interface ProductoDetalle extends Producto {
  grado_alcoholico: number | null
  detalle_empaque: string | null
  precio_referencia_tienda: number | null
  precio_reventa_min: number
  precio_reventa_max: number
  margen_estimado_unidad: number
}

export interface Filtros {
  categorias: string[]
  marcas: string[]
}

export interface CartItem {
  producto: Producto
  cantidad: number
}

export interface ProductoQueryParams {
  q?: string
  categoria?: string
  marca?: string
}

export type EstadoPedido = 'PENDIENTE' | 'ENTREGADO'

export interface PedidoItem {
  id: string
  inventario_item_id: string
  producto_nombre: string
  marca: string
  presentacion: string
  cantidad: number
  precio_unitario: number
  subtotal: number
}

export interface Pedido {
  id: string
  usuario_id: number
  usuario_nombre: string
  estado: EstadoPedido
  total: number
  creado_en: string
  actualizado_en: string
  items: PedidoItem[]
}

export interface PedidoCreatePayload {
  usuario_id: number
  items: Array<{
    inventario_id: string
    cantidad: number
  }>
}
