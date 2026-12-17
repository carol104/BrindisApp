-- ============================================================================
-- ESQUEMA DE BASE DE DATOS ESCALABLE PARA INVENTARIO Y REVENTA DE LICORES
-- Motor: PostgreSQL 16+
-- Arquitectura: Normalizada (3FN) + Catálogo Maestro + Lotes/Unidades + Precios
-- ============================================================================

-- Extensiones útiles
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- 1. CATÁLOGOS MAESTROS (Evitan duplicación de texto y facilitan filtros)
-- ============================================================================

CREATE TABLE categorias (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(80) NOT NULL UNIQUE, -- Ej: Whisky, Vino Espumante, Ron, Tequila
    descripcion TEXT,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE subcategorias (
    id SERIAL PRIMARY KEY,
    categoria_id INT NOT NULL REFERENCES categorias(id) ON DELETE RESTRICT,
    nombre VARCHAR(100) NOT NULL, -- Ej: Blended Scotch, Single Malt, Bourbon, Tennessee Whiskey, Frizzante Rosato
    UNIQUE (categoria_id, nombre)
);

CREATE TABLE marcas (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL UNIQUE, -- Ej: Johnnie Walker, Buchanan's, Old Times, Chivas Regal
    pais_origen VARCHAR(80),             -- Ej: Escocia, Ecuador, EE. UU., Italia
    activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE presentaciones (
    id SERIAL PRIMARY KEY,
    volumen_ml INT NOT NULL UNIQUE,      -- Ej: 500, 700, 745, 750, 800, 1000, 1400, 1750
    etiqueta VARCHAR(40) NOT NULL        -- Ej: '500 ml', '750 ml', '1 Litro'
);

-- ============================================================================
-- 2. CATÁLOGO DE PRODUCTOS (SKU Base)
-- ============================================================================

CREATE TABLE productos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sku VARCHAR(50) UNIQUE,              -- Código interno o código de barras
    nombre VARCHAR(180) NOT NULL,        -- Ej: 'Johnnie Walker Black Label 12 Años'
    categoria_id INT NOT NULL REFERENCES categorias(id),
    subcategoria_id INT REFERENCES subcategorias(id),
    marca_id INT NOT NULL REFERENCES marcas(id),
    presentacion_id INT NOT NULL REFERENCES presentaciones(id),
    anejo_anos SMALLINT,                 -- NULL si no aplica, 12, 15, 18, etc.
    grado_alcoholico NUMERIC(4,2),       -- Ej: 40.00, 43.00, 35.00
    es_pack BOOLEAN NOT NULL DEFAULT FALSE,
    detalle_empaque VARCHAR(150),        -- Ej: 'Botella individual', 'Estuche + Vaso Gratis', 'Caja + Licorera'
    imagen_url TEXT,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_productos_marca ON productos(marca_id);
CREATE INDEX idx_productos_categoria ON productos(categoria_id);
CREATE INDEX idx_productos_nombre ON productos(nombre);

-- ============================================================================
-- 3. VARIANTES DE INVENTARIO / CONTROL FISCAL Y STOCK
-- Permite diferenciar botellas con timbre SENAE/SRI vs Duty Free/Sin timbre
-- ============================================================================

CREATE TYPE estado_fiscal_enum AS ENUM (
    'TIMBRE_SENAE',
    'TIMBRE_SRI_SIMAR',
    'CONTROL_ECUADOR',
    'SIN_TIMBRE_DUTY_FREE',
    'NO_APLICA'
);

CREATE TABLE inventario_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    producto_id UUID NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
    estado_fiscal estado_fiscal_enum NOT NULL DEFAULT 'NO_APLICA',
    ubicacion VARCHAR(100) DEFAULT 'Bodega Principal',
    stock_actual INT NOT NULL DEFAULT 0 CHECK (stock_actual >= 0),
    stock_minimo INT NOT NULL DEFAULT 1,
    costo_compra_unitario NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    precio_referencia_tienda NUMERIC(10,2),
    precio_reventa_min NUMERIC(10,2) NOT NULL,
    precio_reventa_max NUMERIC(10,2) NOT NULL,
    precio_venta_fijo NUMERIC(10,2),     -- Precio final elegido para la app
    notas TEXT,
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (producto_id, estado_fiscal, ubicacion)
);

-- ============================================================================
-- 4. HISTORIAL DE MOVIMIENTOS Y VENTAS (Escalabilidad operativa)
-- ============================================================================

CREATE TYPE tipo_movimiento_enum AS ENUM (
    'ENTRADA_COMPRA',
    'SALIDA_VENTA',
    'AJUSTE_INVENTARIO',
    'MERMA_ROTURA'
);

CREATE TABLE movimientos_inventario (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    inventario_item_id UUID NOT NULL REFERENCES inventario_items(id) ON DELETE RESTRICT,
    tipo tipo_movimiento_enum NOT NULL,
    cantidad INT NOT NULL CHECK (cantidad > 0),
    precio_unitario NUMERIC(10,2) NOT NULL,
    cliente_o_proveedor VARCHAR(150),
    observacion TEXT,
    fecha_movimiento TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Trigger para actualizar stock automáticamente al registrar un movimiento
CREATE OR REPLACE FUNCTION actualizar_stock_inventario()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.tipo = 'ENTRADA_COMPRA' THEN
        UPDATE inventario_items
        SET stock_actual = stock_actual + NEW.cantidad,
            actualizado_en = NOW()
        WHERE id = NEW.inventario_item_id;
    ELSIF NEW.tipo IN ('SALIDA_VENTA', 'MERMA_ROTURA') THEN
        UPDATE inventario_items
        SET stock_actual = stock_actual - NEW.cantidad,
            actualizado_en = NOW()
        WHERE id = NEW.inventario_item_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_movimiento_stock
AFTER INSERT ON movimientos_inventario
FOR EACH ROW
EXECUTE FUNCTION actualizar_stock_inventario();

-- ============================================================================
-- 5. VISTA LISTA PARA CONSUMIR DESDE TU API EN FASTAPI / REACT
-- ============================================================================

CREATE OR REPLACE VIEW vw_catalogo_inventario AS
SELECT
    i.id AS inventario_id,
    p.id AS producto_id,
    p.sku,
    p.nombre AS producto,
    c.nombre AS categoria,
    sc.nombre AS subcategoria,
    m.nombre AS marca,
    m.pais_origen,
    pr.volumen_ml,
    pr.etiqueta AS presentacion,
    p.anejo_anos,
    p.grado_alcoholico,
    p.detalle_empaque,
    p.imagen_url,
    i.estado_fiscal,
    i.stock_actual,
    i.precio_referencia_tienda,
    i.precio_reventa_min,
    i.precio_reventa_max,
    COALESCE(i.precio_venta_fijo, i.precio_reventa_min) AS precio_publico,
    (COALESCE(i.precio_venta_fijo, i.precio_reventa_min) - COALESCE(i.precio_referencia_tienda, 0)) AS margen_estimado_unidad
FROM inventario_items i
JOIN productos p ON p.id = i.producto_id
JOIN categorias c ON c.id = p.categoria_id
LEFT JOIN subcategorias sc ON sc.id = p.subcategoria_id
JOIN marcas m ON m.id = p.marca_id
JOIN presentaciones pr ON pr.id = p.presentacion_id
WHERE p.activo = TRUE;

-- ============================================================================
-- 6. DATOS SEMILLA (SEED) - TUS 25 BOTELLAS CONSOLIDADAS (23 ÍTEMS ÚNICOS)
-- ============================================================================

INSERT INTO categorias (nombre, descripcion) VALUES
('Whisky', 'Destilados de grano envejecidos en barrica'),
('Vino Espumante', 'Vinos con gas carbónico natural o añadido');

INSERT INTO subcategorias (categoria_id, nombre) VALUES
((SELECT id FROM categorias WHERE nombre = 'Whisky'), 'Blended Scotch Whisky'),
((SELECT id FROM categorias WHERE nombre = 'Whisky'), 'Blended Malt Scotch Whisky'),
((SELECT id FROM categorias WHERE nombre = 'Whisky'), 'Whisky Nacional / Blended'),
((SELECT id FROM categorias WHERE nombre = 'Whisky'), 'American Blended Whiskey'),
((SELECT id FROM categorias WHERE nombre = 'Whisky'), 'Licor de Tennessee Whiskey'),
((SELECT id FROM categorias WHERE nombre = 'Vino Espumante'), 'Vino Frizzante Rosato');

INSERT INTO marcas (nombre, pais_origen) VALUES
('John Morris', 'Ecuador'),
('Lambrusco Dell''Emilia', 'Italia'),
('Buchanan''s', 'Escocia'),
('Something Special', 'Escocia'),
('Old Parr', 'Escocia'),
('Old King', 'Ecuador'),
('Jack Daniel''s', 'EE. UU.'),
('Passport Scotch', 'Escocia'),
('Black Owl', 'Ecuador'),
('Johnnie Walker', 'Escocia'),
('Special Reserve', 'Escocia'),
('Old Times', 'Ecuador'),
('Chivas Regal', 'Escocia'),
('Ballantine''s', 'Escocia');

INSERT INTO presentaciones (volumen_ml, etiqueta) VALUES
(700, '700 ml'),
(745, '745 ml'),
(750, '750 ml'),
(1000, '1 Litro');

-- Inserción de Productos y su Inventario inicial mediante bloque DO
DO $$
DECLARE
    v_prod_id UUID;
    v_cat_whisky INT := (SELECT id FROM categorias WHERE nombre = 'Whisky');
    v_cat_vino INT := (SELECT id FROM categorias WHERE nombre = 'Vino Espumante');
    v_sub_scotch INT := (SELECT id FROM subcategorias WHERE nombre = 'Blended Scotch Whisky');
    v_sub_malt INT := (SELECT id FROM subcategorias WHERE nombre = 'Blended Malt Scotch Whisky');
    v_sub_nac INT := (SELECT id FROM subcategorias WHERE nombre = 'Whisky Nacional / Blended');
    v_sub_amer INT := (SELECT id FROM subcategorias WHERE nombre = 'American Blended Whiskey');
    v_sub_tenn INT := (SELECT id FROM subcategorias WHERE nombre = 'Licor de Tennessee Whiskey');
    v_sub_frizz INT := (SELECT id FROM subcategorias WHERE nombre = 'Vino Frizzante Rosato');
    v_ml_700 INT := (SELECT id FROM presentaciones WHERE volumen_ml = 700);
    v_ml_745 INT := (SELECT id FROM presentaciones WHERE volumen_ml = 745);
    v_ml_750 INT := (SELECT id FROM presentaciones WHERE volumen_ml = 750);
    v_ml_1000 INT := (SELECT id FROM presentaciones WHERE volumen_ml = 1000);
BEGIN
    -- 1. John Morris Black 750ml + Vaso Gratis
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, grado_alcoholico, es_pack, detalle_empaque, imagen_url)
    VALUES ('LIC-001', 'Whisky John Morris Black + Vaso Gratis', v_cat_whisky, v_sub_nac, (SELECT id FROM marcas WHERE nombre = 'John Morris'), v_ml_750, 40.00, TRUE, 'Caja negra con vaso gratis', '/images/licores/jhon_morris.jpeg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'CONTROL_ECUADOR', 1, 11.01, 11.01, 13.00, 14.50, 13.50);

    -- 2. Buchanan's DeLuxe 12 Años 750ml (Cantidad: 2)
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, anejo_anos, grado_alcoholico, detalle_empaque, imagen_url)
    VALUES ('LIC-003', 'Whisky Buchanan''s DeLuxe 12 Años', v_cat_whisky, v_sub_scotch, (SELECT id FROM marcas WHERE nombre = 'Buchanan''s'), v_ml_750, 12, 40.00, 'Botella verde clásica sin caja', '/images/licores/buchanans_deluxe.jpeg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'NO_APLICA', 2, 54.50, 54.50, 58.00, 62.00, 60.00);

    -- 3. Something Special 750ml (Con timbre SENAE)
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, grado_alcoholico, detalle_empaque, imagen_url)
    VALUES ('LIC-004', 'Whisky Something Special Blended Scotch', v_cat_whisky, v_sub_scotch, (SELECT id FROM marcas WHERE nombre = 'Something Special'), v_ml_750, 40.00, 'Botella facetada estándar', '/images/licores/something_special.jpeg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'TIMBRE_SENAE', 4, 19.28, 19.28, 22.00, 24.00, 23.00);

    -- 4. Something Special 750ml (Sin timbre visible)
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo, notas)
    VALUES (v_prod_id, 'SIN_TIMBRE_DUTY_FREE', 1, 19.28, 19.28, 20.00, 23.00, 21.50, 'Sin timbre fiscal visible');

    -- 5. Something Special 750ml (Cápsula dorada)
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, grado_alcoholico, detalle_empaque, imagen_url)
    VALUES ('LIC-005', 'Whisky Something Special Edición Cápsula Dorada', v_cat_whisky, v_sub_scotch, (SELECT id FROM marcas WHERE nombre = 'Something Special'), v_ml_750, 40.00, 'Botella facetada cápsula dorada', '/images/licores/lic-005.svg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'SIN_TIMBRE_DUTY_FREE', 1, 19.28, 19.28, 20.00, 23.00, 21.50);

    -- 6. Grand Old Parr 12 Años 1000ml
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, anejo_anos, grado_alcoholico, detalle_empaque, imagen_url)
    VALUES ('LIC-006', 'Whisky Grand Old Parr 12 Años', v_cat_whisky, v_sub_scotch, (SELECT id FROM marcas WHERE nombre = 'Old Parr'), v_ml_1000, 12, 40.00, 'Estuche dorado texturizado', '/images/licores/lic-006.svg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'NO_APLICA', 1, 61.50, 61.50, 62.00, 65.00, 64.00);

    -- 7. Whisky Old King 750ml + Licorera Gratis
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, grado_alcoholico, es_pack, detalle_empaque, imagen_url)
    VALUES ('LIC-007', 'Whisky Old King + Licorera Gratis', v_cat_whisky, v_sub_nac, (SELECT id FROM marcas WHERE nombre = 'Old King'), v_ml_750, 40.00, TRUE, 'Caja exhibidora negra con botella decantadora', '/images/licores/lic-007.svg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'CONTROL_ECUADOR', 1, 10.50, 10.50, 13.00, 15.00, 14.00);

    -- 8. Jack Daniel's Tennessee Honey 700ml
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, grado_alcoholico, detalle_empaque, imagen_url)
    VALUES ('LIC-008', 'Whiskey Jack Daniel''s Tennessee Honey', v_cat_whisky, v_sub_tenn, (SELECT id FROM marcas WHERE nombre = 'Jack Daniel''s'), v_ml_700, 35.00, 'Botella cuadrada sin caja', '/images/licores/lic-008.svg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'NO_APLICA', 1, 49.31, 49.31, 55.00, 59.00, 57.00);

    -- 9. Passport Scotch 700ml
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, grado_alcoholico, detalle_empaque, imagen_url)
    VALUES ('LIC-009', 'Whisky Passport Scotch', v_cat_whisky, v_sub_scotch, (SELECT id FROM marcas WHERE nombre = 'Passport Scotch'), v_ml_700, 40.00, 'Botella cuadrada verde', '/images/licores/lic-009.svg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'TIMBRE_SENAE', 1, 14.28, 14.28, 17.00, 19.00, 18.00);

    -- 10. Black Owl Finest Rare Old Whiskey 750ml
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, grado_alcoholico, detalle_empaque, imagen_url)
    VALUES ('LIC-010', 'Whiskey Black Owl Finest Rare Old', v_cat_whisky, v_sub_amer, (SELECT id FROM marcas WHERE nombre = 'Black Owl'), v_ml_750, 40.00, 'Botella negra mate', '/images/licores/lic-010.svg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'CONTROL_ECUADOR', 1, 9.50, 9.50, 12.00, 14.00, 13.00);

    -- 12. Johnnie Walker Red Label 750ml
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, grado_alcoholico, detalle_empaque, imagen_url)
    VALUES ('LIC-011', 'Whisky Johnnie Walker Red Label', v_cat_whisky, v_sub_scotch, (SELECT id FROM marcas WHERE nombre = 'Johnnie Walker'), v_ml_750, 40.00, 'Botella rectangular clásica', '/images/licores/lic-011.svg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'TIMBRE_SENAE', 1, 17.33, 17.33, 21.00, 23.50, 22.00);

    -- 13. Buchanan's DeLuxe 12 Años 1000ml
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, anejo_anos, grado_alcoholico, detalle_empaque, imagen_url)
    VALUES ('LIC-012', 'Whisky Buchanan''s DeLuxe 12 Años', v_cat_whisky, v_sub_scotch, (SELECT id FROM marcas WHERE nombre = 'Buchanan''s'), v_ml_1000, 12, 40.00, 'Botella verde 1 Litro', '/images/licores/lic-012.svg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'TIMBRE_SENAE', 1, 67.51, 67.51, 74.00, 78.00, 76.00);

    -- 14 & 15. Johnnie Walker Red Label 1000ml (2 con timbre + 1 sin timbre visible)
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, grado_alcoholico, detalle_empaque, imagen_url)
    VALUES ('LIC-013', 'Whisky Johnnie Walker Red Label', v_cat_whisky, v_sub_scotch, (SELECT id FROM marcas WHERE nombre = 'Johnnie Walker'), v_ml_1000, 40.00, 'Botella rectangular 1 Litro', '/images/licores/lic-013.svg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'TIMBRE_SENAE', 2, 26.15, 26.15, 31.00, 34.00, 32.50);
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo, notas)
    VALUES (v_prod_id, 'SIN_TIMBRE_DUTY_FREE', 1, 26.15, 26.15, 30.00, 33.00, 31.50, 'Sin timbre fiscal visible');

    -- 16. Special Reserve Black Premium 700ml
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, grado_alcoholico, detalle_empaque, imagen_url)
    VALUES ('LIC-014', 'Whisky Special Reserve Black Premium', v_cat_whisky, v_sub_scotch, (SELECT id FROM marcas WHERE nombre = 'Special Reserve'), v_ml_700, 40.00, 'Botella redonda etiqueta dorada/negra', '/images/licores/lic-014.svg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'CONTROL_ECUADOR', 1, 13.50, 13.50, 16.00, 18.50, 17.00);

    -- 17. Johnnie Walker Black Label 12 Años 750ml
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, anejo_anos, grado_alcoholico, detalle_empaque, imagen_url)
    VALUES ('LIC-015', 'Whisky Johnnie Walker Black Label 12 Años', v_cat_whisky, v_sub_scotch, (SELECT id FROM marcas WHERE nombre = 'Johnnie Walker'), v_ml_750, 12, 40.00, 'Botella rectangular clásica', '/images/licores/lic-015.svg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'NO_APLICA', 1, 49.72, 49.72, 55.00, 59.00, 57.00);

    -- 18. Old Times Black 745ml
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, grado_alcoholico, detalle_empaque, imagen_url)
    VALUES ('LIC-016', 'Whisky Old Times Black', v_cat_whisky, v_sub_nac, (SELECT id FROM marcas WHERE nombre = 'Old Times'), v_ml_745, 40.00, 'Botella rectangular', '/images/licores/lic-016.svg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'TIMBRE_SRI_SIMAR', 1, 10.99, 10.99, 13.00, 14.50, 13.50);

    -- 19. John Morris Blue (Special Blue) 750ml
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, grado_alcoholico, detalle_empaque, imagen_url)
    VALUES ('LIC-017', 'Whisky John Morris Blue (Special Blue)', v_cat_whisky, v_sub_nac, (SELECT id FROM marcas WHERE nombre = 'John Morris'), v_ml_750, 40.00, 'Botella decantador facetado', '/images/licores/lic-017.svg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'CONTROL_ECUADOR', 1, 12.23, 12.23, 14.50, 16.50, 15.50);

    -- 20. Johnnie Walker Green Label 15 Años 750ml
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, anejo_anos, grado_alcoholico, detalle_empaque, imagen_url)
    VALUES ('LIC-018', 'Whisky Johnnie Walker Green Label 15 Años', v_cat_whisky, v_sub_malt, (SELECT id FROM marcas WHERE nombre = 'Johnnie Walker'), v_ml_750, 15, 43.00, 'Botella rectangular Blended Malt', '/images/licores/lic-018.svg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'TIMBRE_SENAE', 1, 90.00, 90.00, 98.00, 108.00, 102.00);

    -- 21. Chivas Regal 12 Años 700ml
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, anejo_anos, grado_alcoholico, detalle_empaque, imagen_url)
    VALUES ('LIC-019', 'Whisky Chivas Regal 12 Años (XII)', v_cat_whisky, v_sub_scotch, (SELECT id FROM marcas WHERE nombre = 'Chivas Regal'), v_ml_700, 12, 40.00, 'Botella clásica', '/images/licores/lic-019.svg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'TIMBRE_SENAE', 1, 40.35, 40.35, 45.00, 49.00, 47.00);

    -- 22. Johnnie Walker Black Label 12 Años 1000ml
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, anejo_anos, grado_alcoholico, detalle_empaque, imagen_url)
    VALUES ('LIC-020', 'Whisky Johnnie Walker Black Label 12 Años', v_cat_whisky, v_sub_scotch, (SELECT id FROM marcas WHERE nombre = 'Johnnie Walker'), v_ml_1000, 12, 40.00, 'Botella rectangular 1 Litro', '/images/licores/lic-020.svg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'TIMBRE_SENAE', 1, 72.54, 72.54, 78.00, 84.00, 80.00);

    -- 23. Ballantine's Finest 750ml
    INSERT INTO productos (sku, nombre, categoria_id, subcategoria_id, marca_id, presentacion_id, grado_alcoholico, detalle_empaque, imagen_url)
    VALUES ('LIC-021', 'Whisky Ballantine''s Finest', v_cat_whisky, v_sub_scotch, (SELECT id FROM marcas WHERE nombre = 'Ballantine''s'), v_ml_750, 40.00, 'Botella cuadrada marrón oscura', '/images/licores/lic-021.svg')
    RETURNING id INTO v_prod_id;
    INSERT INTO inventario_items (producto_id, estado_fiscal, stock_actual, costo_compra_unitario, precio_referencia_tienda, precio_reventa_min, precio_reventa_max, precio_venta_fijo)
    VALUES (v_prod_id, 'TIMBRE_SENAE', 1, 19.45, 19.45, 23.00, 25.00, 24.00);
END $$;

-- ============================================================================
-- 7. PEDIDOS / CARRITOS ENVIADOS AL ADMIN (Sin login: Usuario #1 por defecto)
-- ============================================================================

CREATE TYPE pedido_estado_enum AS ENUM ('PENDIENTE', 'ENTREGADO');

CREATE TABLE pedidos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    usuario_id INT NOT NULL DEFAULT 1,
    usuario_nombre VARCHAR(100) NOT NULL DEFAULT 'Usuario 1',
    estado pedido_estado_enum NOT NULL DEFAULT 'PENDIENTE',
    total NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE pedido_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    pedido_id UUID NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
    inventario_item_id UUID NOT NULL REFERENCES inventario_items(id) ON DELETE RESTRICT,
    producto_nombre VARCHAR(180) NOT NULL,
    marca VARCHAR(100) NOT NULL,
    presentacion VARCHAR(40) NOT NULL,
    cantidad INT NOT NULL CHECK (cantidad > 0),
    precio_unitario NUMERIC(10,2) NOT NULL,
    subtotal NUMERIC(10,2) NOT NULL
);

CREATE INDEX idx_pedidos_estado ON pedidos(estado);
CREATE INDEX idx_pedidos_creado_en ON pedidos(creado_en DESC);
