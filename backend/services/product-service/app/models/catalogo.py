from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
import uuid

from ..database.connection import Base


class Categoria(Base):
    __tablename__ = "categorias"

    id = Column(Integer, primary_key=True)
    nombre = Column(String(80), nullable=False, unique=True)
    descripcion = Column(Text, nullable=True)
    activo = Column(Boolean, nullable=False, default=True)
    creado_en = Column(DateTime(timezone=True), nullable=False)


class Subcategoria(Base):
    __tablename__ = "subcategorias"

    id = Column(Integer, primary_key=True)
    categoria_id = Column(Integer, ForeignKey("categorias.id"), nullable=False)
    nombre = Column(String(100), nullable=False)


class Marca(Base):
    __tablename__ = "marcas"

    id = Column(Integer, primary_key=True)
    nombre = Column(String(100), nullable=False, unique=True)
    pais_origen = Column(String(80), nullable=True)
    activo = Column(Boolean, nullable=False, default=True)


class Presentacion(Base):
    __tablename__ = "presentaciones"

    id = Column(Integer, primary_key=True)
    volumen_ml = Column(Integer, nullable=False, unique=True)
    etiqueta = Column(String(40), nullable=False)


class Producto(Base):
    __tablename__ = "productos"

    id = Column(UUID(as_uuid=True), primary_key=True)
    sku = Column(String(50), unique=True, nullable=True)
    nombre = Column(String(180), nullable=False)
    categoria_id = Column(Integer, ForeignKey("categorias.id"), nullable=False)
    subcategoria_id = Column(Integer, ForeignKey("subcategorias.id"), nullable=True)
    marca_id = Column(Integer, ForeignKey("marcas.id"), nullable=False)
    presentacion_id = Column(Integer, ForeignKey("presentaciones.id"), nullable=False)
    anejo_anos = Column(SmallInteger, nullable=True)
    grado_alcoholico = Column(Numeric(4, 2), nullable=True)
    es_pack = Column(Boolean, nullable=False, default=False)
    detalle_empaque = Column(String(150), nullable=True)
    imagen_url = Column(Text, nullable=True)
    activo = Column(Boolean, nullable=False, default=True)
    creado_en = Column(DateTime(timezone=True), nullable=False)
    actualizado_en = Column(DateTime(timezone=True), nullable=False)


class InventarioItem(Base):
    __tablename__ = "inventario_items"

    id = Column(UUID(as_uuid=True), primary_key=True)
    producto_id = Column(UUID(as_uuid=True), ForeignKey("productos.id"), nullable=False)
    estado_fiscal = Column(String(40), nullable=False)
    ubicacion = Column(String(100), nullable=True)
    stock_actual = Column(Integer, nullable=False, default=0)
    stock_minimo = Column(Integer, nullable=False, default=1)
    costo_compra_unitario = Column(Numeric(10, 2), nullable=False)
    precio_referencia_tienda = Column(Numeric(10, 2), nullable=True)
    precio_reventa_min = Column(Numeric(10, 2), nullable=False)
    precio_reventa_max = Column(Numeric(10, 2), nullable=False)
    precio_venta_fijo = Column(Numeric(10, 2), nullable=True)
    notas = Column(Text, nullable=True)
    actualizado_en = Column(DateTime(timezone=True), nullable=False)


class MovimientoInventario(Base):
    __tablename__ = "movimientos_inventario"

    id = Column(UUID(as_uuid=True), primary_key=True)
    inventario_item_id = Column(UUID(as_uuid=True), ForeignKey("inventario_items.id"), nullable=False)
    tipo = Column(String(40), nullable=False)
    cantidad = Column(Integer, nullable=False)
    precio_unitario = Column(Numeric(10, 2), nullable=False)
    cliente_o_proveedor = Column(String(150), nullable=True)
    observacion = Column(Text, nullable=True)
    fecha_movimiento = Column(DateTime(timezone=True), nullable=False)


class CatalogoInventario(Base):
    """Read-only ORM mapping for the PostgreSQL view vw_catalogo_inventario."""

    __tablename__ = "vw_catalogo_inventario"
    __table_args__ = {"info": {"is_view": True}}

    inventario_id = Column(UUID(as_uuid=True), primary_key=True)
    producto_id = Column(UUID(as_uuid=True), nullable=False)
    sku = Column(String(50), nullable=True)
    producto = Column(String(180), nullable=False)
    categoria = Column(String(80), nullable=False)
    subcategoria = Column(String(100), nullable=True)
    marca = Column(String(100), nullable=False)
    pais_origen = Column(String(80), nullable=True)
    volumen_ml = Column(Integer, nullable=False)
    presentacion = Column(String(40), nullable=False)
    anejo_anos = Column(SmallInteger, nullable=True)
    grado_alcoholico = Column(Numeric(4, 2), nullable=True)
    detalle_empaque = Column(String(150), nullable=True)
    imagen_url = Column(Text, nullable=True)
    estado_fiscal = Column(String(40), nullable=False)
    stock_actual = Column(Integer, nullable=False)
    precio_referencia_tienda = Column(Numeric(10, 2), nullable=True)
    precio_reventa_min = Column(Numeric(10, 2), nullable=False)
    precio_reventa_max = Column(Numeric(10, 2), nullable=False)
    precio_publico = Column(Numeric(10, 2), nullable=False)
    margen_estimado_unidad = Column(Numeric(10, 2), nullable=False)


class Pedido(Base):
    __tablename__ = "pedidos"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    usuario_id = Column(String(128), nullable=False, default="1")
    usuario_nombre = Column(String(100), nullable=False, default="Usuario 1")
    nombre_destinatario = Column(String(120), nullable=True)
    estado = Column(String(20), nullable=False, default="PENDIENTE")
    total = Column(Numeric(10, 2), nullable=False, default=0)
    creado_en = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    actualizado_en = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    items = relationship(
        "PedidoItem",
        back_populates="pedido",
        cascade="all, delete-orphan",
        order_by="PedidoItem.producto_nombre",
    )


class PedidoItem(Base):
    __tablename__ = "pedido_items"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    pedido_id = Column(
        UUID(as_uuid=True),
        ForeignKey("pedidos.id", ondelete="CASCADE"),
        nullable=False,
    )
    inventario_item_id = Column(
        UUID(as_uuid=True),
        ForeignKey("inventario_items.id", ondelete="RESTRICT"),
        nullable=False,
    )
    producto_nombre = Column(String(180), nullable=False)
    marca = Column(String(100), nullable=False)
    presentacion = Column(String(40), nullable=False)
    cantidad = Column(Integer, nullable=False)
    precio_unitario = Column(Numeric(10, 2), nullable=False)
    subtotal = Column(Numeric(10, 2), nullable=False)

    pedido = relationship("Pedido", back_populates="items")
