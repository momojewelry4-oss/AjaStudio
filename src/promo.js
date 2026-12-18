// ═══════════════════════════════════════════════════════════════════
// EDITAR PRECIOS DE AJÁ STUDIO — TODO EN ESTE ARCHIVO (src/promo.js)
// ═══════════════════════════════════════════════════════════════════
// 1. Por defecto, el cambio de año es AUTOMÁTICO, usando hora de Colombia.
//    A partir del 1 de enero de 2027 se aplicará el aumento al abrir o
//    recargar la página. No tienes que editar el código ese día.
// 2. Si prefieres controlar el cambio, usa MODO_PRECIOS:
//    'automatico' = según la fecha, 'promo' = antiguos, 'nuevo' = nuevos.
// 3. Para cambiar cuánto aumentan o la fecha, edita estos tres valores.
export const MODO_PRECIOS = 'automatico';
export const FECHA_NUEVOS_PRECIOS = '2027-01-01'; // año-mes-día
export const AUMENTO_DESPUES_DE_PROMO = 10;       // porcentaje

// Precios BASE de las figuras (pesos colombianos, antes del aumento).
// Cambia estos valores para que la portada y el cotizador coincidan.
export const PRECIOS_BASE = Object.freeze({
  individualPorCm: 10000,
  pareja7_5cm: 130000,
  pareja12cm: 200000,
  mascotaAdicionalS: 35000,
  mascotaAdicionalM: 40000,
  bonitosYGorditos: 50000,
  cabezoncitos: 50000,
});

// El accesorio personalizado tiene precio propio (NO recibe otro 10%).
export const LLAVERO_ACCESORIO_DURANTE_PROMO = 7000;
export const LLAVERO_ACCESORIO_DESPUES_PROMO = 10000;
// La conversión de una figurita a llavero NO tiene costo adicional.
// Los envíos se configuran por separado en src/envios.js.

// ───── Lógica: no necesitas tocar lo que sigue ─────
export function fechaColombia(fecha = new Date()) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(fecha);
  const obtener = tipo => partes.find(p => p.type === tipo).value;
  return [obtener('year'), obtener('month'), obtener('day')].join('-');
}
export function preciosEn(fecha = new Date(), modo = MODO_PRECIOS) {
  const promoActiva = modo === 'promo' || (modo === 'automatico' && fechaColombia(fecha) < FECHA_NUEVOS_PRECIOS);
  return {
    promoActiva,
    factor: promoActiva ? 1 : 1 + AUMENTO_DESPUES_DE_PROMO / 100,
    accesorio: promoActiva ? LLAVERO_ACCESORIO_DURANTE_PROMO : LLAVERO_ACCESORIO_DESPUES_PROMO,
  };
}
const vigente = preciosEn();
export const PROMO_ACTIVA = vigente.promoActiva;
export const FACTOR_PRECIO = vigente.factor;
export const PRECIO_LLAVERO_ACCESORIO_ACTUAL = vigente.accesorio;
export const ajustar = (valor) => Math.round((valor * FACTOR_PRECIO) / 100) * 100;
export const precioTexto = (valor) => '$' + ajustar(valor).toLocaleString('es-CO');
export const dinero = (valor) => valor.toLocaleString('es-CO', {
  style: 'currency', currency: 'COP', maximumFractionDigits: 0,
});
