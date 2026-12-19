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

export type EstadoPedido = 'PENDIENTE' | 'ENTREGADO' | 'CANCELADO'
export type EstadoPedidoAdmin = Exclude<EstadoPedido, 'CANCELADO'>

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
  nombre_destinatario: string | null
  estado: EstadoPedido
  total: number
  creado_en: string
  actualizado_en: string
  items: PedidoItem[]
}

export interface PedidoCreatePayload {
  usuario_id: number
  nombre_destinatario?: string | null
  items: Array<{
    inventario_id: string
    cantidad: number
  }>
}

export interface PedidoUpdatePayload {
  nombre_destinatario: string | null
  items: Array<{
    inventario_id: string
    cantidad: number
  }>
}

export interface AdminCategoria {
  id: number
  nombre: string
  descripcion: string | null
  activo: boolean
  creado_en: string
}

export interface AdminMarca {
  id: number
  nombre: string
}

export interface AdminPresentacion {
  id: number
  volumen_ml: number
  etiqueta: string
}

export interface AdminCatalogoOpciones {
  categorias: AdminCategoria[]
  marcas: AdminMarca[]
  presentaciones: AdminPresentacion[]
}

export interface AdminProducto {
  inventario_id: string
  producto_id: string
  sku: string | null
  producto: string
  categoria_id: number
  categoria: string
  subcategoria_id: number | null
  subcategoria: string | null
  marca_id: number
  marca: string
  presentacion_id: number
  presentacion: string
  volumen_ml: number
  anejo_anos: number | null
  grado_alcoholico: number | null
  es_pack: boolean
  detalle_empaque: string | null
  imagen_url: string | null
  estado_fiscal: string
  ubicacion: string | null
  stock_actual: number
  stock_minimo: number
  costo_compra_unitario: number
  precio_referencia_tienda: number | null
  precio_reventa_min: number
  precio_reventa_max: number
  precio_venta_fijo: number | null
  notas: string | null
  activo: boolean
}

export interface AdminProductoInput {
  sku: string | null
  producto: string
  categoria_id: number
  subcategoria_id: number | null
  marca_id: number
  presentacion_id: number
  anejo_anos: number | null
  grado_alcoholico: number | null
  es_pack: boolean
  detalle_empaque: string | null
  imagen_url: string | null
  estado_fiscal: string
  ubicacion: string | null
  stock_actual: number
  stock_minimo: number
  costo_compra_unitario: number
  precio_referencia_tienda: number | null
  precio_reventa_min: number
  precio_reventa_max: number
  precio_venta_fijo: number | null
  notas: string | null
  activo: boolean
}
