// ═════════════════════════════════════════════════════════════
// ✏️ PROMOCIÓN DE FIN DE AÑO  ←←← ESTE ES EL ÚNICO LUGAR QUE CAMBIAS
// ─────────────────────────────────────────────────────────────
// PROMO_ACTIVA = true  → precios de este año + aviso de envíos gratis.
// PROMO_ACTIVA = false → desaparece el aviso y TODOS los precios de la
//                        página suben el porcentaje de abajo.
// ═════════════════════════════════════════════════════════════
export const PROMO_ACTIVA = true;

// Cuánto suben los precios cuando la promoción termina (en %)
export const AUMENTO_DESPUES_DE_PROMO = 10;

// Multiplicador que se aplica a todos los precios
export const FACTOR_PRECIO = PROMO_ACTIVA
  ? 1
  : 1 + AUMENTO_DESPUES_DE_PROMO / 100;

// Aplica el aumento a un precio base (redondeado a los $100)
export const ajustar = (valor) =>
  Math.round((valor * FACTOR_PRECIO) / 100) * 100;

// "$75.000" (para los textos de la página)
export const precioTexto = (valor) =>
  '$' + ajustar(valor).toLocaleString('es-CO');

// "$ 75.000" (para el cotizador y el carrito)
export const dinero = (valor) =>
  valor.toLocaleString('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  });
