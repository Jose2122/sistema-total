/**
 * Filtra entradas de historial_compras de un ítem evitando duplicar la misma compra
 * cuando coexisten la Orden de Compra (ODC) y su factura/soporte (FAC),
 * y descartando entradas con monto 0 cuando existen entradas con monto > 0.
 */
export function filtrarHistorialComprasSinDuplicados(item) {
  const raw = Array.isArray(item?.historial_compras) ? item.historial_compras : [];
  const validos = raw.filter(h => h && h.tipo !== 'JUSTIFICACION' && h.tipo !== 'ANULACION');
  if (validos.length <= 1) return validos;

  const conMonto = validos.filter(h => (Number(h.cant) || 0) * (Number(h.pu) || 0) > 0);
  const base = conMonto.length > 0 ? conMonto : validos;

  const esOdc = (h) => h.tipo === 'ODC' || h.doc_tipo === 'ODC';
  const odcs = base.filter(esOdc);
  const noOdcs = base.filter(h => !esOdc(h));

  if (odcs.length > 0 && noOdcs.length > 0) {
    const cantPedida = Number(item.cantidad_pedida ?? item.cant ?? item.cantidad ?? 0);
    const sumaTotalCant = base.reduce((s, h) => s + (Number(h.cant) || 0), 0);
    if (cantPedida <= 0 || sumaTotalCant > cantPedida * 1.01) {
      return noOdcs;
    }
  }

  return base;
}
