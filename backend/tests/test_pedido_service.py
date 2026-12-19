from datetime import datetime, timezone
from decimal import Decimal
from types import SimpleNamespace
import unittest
from uuid import uuid4

from app.models import Pedido, PedidoItem
from app.schemas.pedido import PedidoItemCreate, PedidoUpdate
from app.config import settings
from app.services.pedido_service import PedidoService, PedidoValidationError
from app.services.pricing import discounted_price


class FakePedidoRepository:
    def __init__(self, pedido: Pedido) -> None:
        self.pedido = pedido

    def get_by_id(self, db, pedido_id, for_update=False):
        return self.pedido if self.pedido.id == pedido_id else None

    def save(self, db, pedido):
        pedido.actualizado_en = datetime.now(timezone.utc)
        for item in pedido.items:
            if item.id is None:
                item.id = uuid4()
            item.pedido_id = pedido.id
        return pedido


class FakeProductoRepository:
    def __init__(self, stocks, catalog=None) -> None:
        self.stocks = stocks
        self.catalog = catalog or {}
        self.movements = []

    def lock_inventory_item(self, db, inventario_id):
        return self.stocks.get(inventario_id)

    def get_by_inventario_id(self, db, inventario_id):
        return self.catalog.get(inventario_id)

    def register_sale(
        self,
        db,
        inventario_id,
        cantidad,
        precio_unitario,
        cliente,
        observacion,
    ):
        self.stocks[inventario_id].stock_actual -= cantidad
        self.movements.append(("sale", inventario_id, cantidad, cliente, observacion))

    def register_return(
        self,
        db,
        inventario_id,
        cantidad,
        precio_unitario,
        cliente,
        observacion,
    ):
        self.stocks[inventario_id].stock_actual += cantidad
        self.movements.append(("return", inventario_id, cantidad, cliente, observacion))


def make_pending_order(inventario_id, cantidad=2, estado="PENDIENTE"):
    pedido_id = uuid4()
    now = datetime.now(timezone.utc)
    pedido = Pedido(
        id=pedido_id,
        usuario_id=1,
        usuario_nombre="Usuario 1",
        nombre_destinatario=None,
        estado=estado,
        total=20,
        creado_en=now,
        actualizado_en=now,
    )
    pedido.items = [
        PedidoItem(
            id=uuid4(),
            pedido_id=pedido_id,
            inventario_item_id=inventario_id,
            producto_nombre="Whisky de prueba",
            marca="Marca de prueba",
            presentacion="750 ml",
            cantidad=cantidad,
            precio_unitario=Decimal("10.00"),
            subtotal=Decimal("20.00"),
        )
    ]
    return pedido


class PedidoServiceTests(unittest.TestCase):
    def test_cancel_pending_order_releases_reserved_stock(self):
        inventario_id = uuid4()
        pedido = make_pending_order(inventario_id)
        producto_repo = FakeProductoRepository(
            {inventario_id: SimpleNamespace(stock_actual=3)}
        )
        service = PedidoService(
            pedido_repo=FakePedidoRepository(pedido),
            producto_repo=producto_repo,
        )

        updated = service.cancelar_pedido(object(), pedido.id, usuario_id=1)

        self.assertEqual(updated.estado, "CANCELADO")
        self.assertEqual(producto_repo.stocks[inventario_id].stock_actual, 5)
        self.assertEqual(producto_repo.movements[0][:3], ("return", inventario_id, 2))

    def test_edit_releases_and_reserves_stock_for_changed_items(self):
        old_inventory_id = uuid4()
        new_inventory_id = uuid4()
        pedido = make_pending_order(old_inventory_id)
        producto_repo = FakeProductoRepository(
            {
                old_inventory_id: SimpleNamespace(stock_actual=3),
                new_inventory_id: SimpleNamespace(stock_actual=5),
            },
            {
                new_inventory_id: SimpleNamespace(
                    inventario_id=new_inventory_id,
                    producto="Nuevo producto",
                    marca="Nueva marca",
                    presentacion="1 litro",
                    precio_publico=Decimal("20.00"),
                )
            },
        )
        service = PedidoService(
            pedido_repo=FakePedidoRepository(pedido),
            producto_repo=producto_repo,
        )
        payload = PedidoUpdate(
            nombre_destinatario="  Ana Pérez  ",
            items=[
                PedidoItemCreate(inventario_id=old_inventory_id, cantidad=1),
                PedidoItemCreate(inventario_id=new_inventory_id, cantidad=2),
            ],
        )

        updated = service.actualizar_pedido(
            object(),
            pedido.id,
            usuario_id=1,
            payload=payload,
        )

        self.assertEqual(updated.nombre_destinatario, "Ana Pérez")
        expected_new_product_price = float(
            discounted_price(Decimal("20.00"), settings.discount_percentage)
        )
        self.assertEqual(updated.total, 10 + expected_new_product_price * 2)
        self.assertEqual(producto_repo.stocks[old_inventory_id].stock_actual, 4)
        self.assertEqual(producto_repo.stocks[new_inventory_id].stock_actual, 3)
        self.assertCountEqual(
            [movement[:3] for movement in producto_repo.movements],
            [
                ("return", old_inventory_id, 1),
                ("sale", new_inventory_id, 2),
            ],
        )

    def test_delivered_order_cannot_be_cancelled(self):
        inventario_id = uuid4()
        pedido = make_pending_order(inventario_id, estado="ENTREGADO")
        producto_repo = FakeProductoRepository(
            {inventario_id: SimpleNamespace(stock_actual=3)}
        )
        service = PedidoService(
            pedido_repo=FakePedidoRepository(pedido),
            producto_repo=producto_repo,
        )

        with self.assertRaises(PedidoValidationError):
            service.cancelar_pedido(object(), pedido.id, usuario_id=1)

        self.assertEqual(producto_repo.movements, [])


if __name__ == "__main__":
    unittest.main()
