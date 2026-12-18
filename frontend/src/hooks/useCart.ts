import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CartItem, Producto } from '../types/catalogo'

const STORAGE_KEY = 'appwhisky_cart_v1'

function loadInitialCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []

    return parsed.flatMap((item): CartItem[] => {
      if (!item || typeof item !== 'object') return []
      const candidate = item as Partial<CartItem>
      const producto = candidate.producto
      const cantidad = candidate.cantidad
      if (
        !producto?.inventario_id ||
        typeof cantidad !== 'number' ||
        !Number.isInteger(cantidad) ||
        !Number.isInteger(producto.stock_actual) ||
        producto.stock_actual <= 0 ||
        cantidad <= 0
      ) {
        return []
      }

      return [{ producto, cantidad: Math.min(cantidad, producto.stock_actual) }]
    })
  } catch {
    return []
  }
}

export function useCart() {
  const [items, setItems] = useState<CartItem[]>(loadInitialCart)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    } catch {
      // Ignore storage quota / privacy mode errors cleanly
    }
  }, [items])

  const addItem = useCallback((producto: Producto, delta = 1) => {
    if (
      !Number.isInteger(producto.stock_actual) ||
      producto.stock_actual <= 0 ||
      !Number.isInteger(delta) ||
      delta <= 0
    ) {
      return
    }

    setItems((prev) => {
      const index = prev.findIndex(
        (item) => item.producto.inventario_id === producto.inventario_id,
      )

      if (index === -1) {
        const nextQty = Math.min(delta, producto.stock_actual)
        return [...prev, { producto, cantidad: nextQty }]
      }

      const current = prev[index]
      const nextQty = Math.min(current.cantidad + delta, producto.stock_actual)
      if (nextQty === current.cantidad && current.producto === producto) return prev

      const next = [...prev]
      next[index] = { producto, cantidad: nextQty }
      return next
    })
  }, [])

  const updateQuantity = useCallback((inventarioId: string, cantidad: number) => {
    setItems((prev) => {
      if (!Number.isInteger(cantidad)) return prev
      if (cantidad <= 0) {
        return prev.filter((item) => item.producto.inventario_id !== inventarioId)
      }

      return prev.flatMap((item) => {
        if (item.producto.inventario_id !== inventarioId) return [item]
        const clamped = Math.min(cantidad, item.producto.stock_actual)
        if (clamped <= 0) return []
        return { ...item, cantidad: clamped }
      })
    })
  }, [])

  const removeItem = useCallback((inventarioId: string) => {
    setItems((prev) =>
      prev.filter((item) => item.producto.inventario_id !== inventarioId),
    )
  }, [])

  const syncProducts = useCallback((productos: Producto[]) => {
    const productsById = new Map(
      productos.map((producto) => [producto.inventario_id, producto]),
    )
    setItems((prev) => {
      let changed = false
      const next = prev.flatMap((item) => {
        const producto = productsById.get(item.producto.inventario_id)
        if (!producto) return [item]
        changed = true
        if (producto.stock_actual <= 0) return []
        return {
          producto,
          cantidad: Math.min(item.cantidad, producto.stock_actual),
        }
      })
      return changed ? next : prev
    })
  }, [])

  const clearCart = useCallback(() => {
    setItems([])
  }, [])

  const getItemQuantity = useCallback(
    (inventarioId: string): number => {
      const found = items.find((item) => item.producto.inventario_id === inventarioId)
      return found ? found.cantidad : 0
    },
    [items],
  )

  const totalItems = useMemo(
    () => items.reduce((acc, item) => acc + item.cantidad, 0),
    [items],
  )

  const subtotal = useMemo(
    () =>
      items.reduce(
        (acc, item) => acc + item.producto.precio_publico * item.cantidad,
        0,
      ),
    [items],
  )

  return {
    items,
    totalItems,
    subtotal,
    addItem,
    updateQuantity,
    removeItem,
    syncProducts,
    clearCart,
    getItemQuantity,
  }
}
