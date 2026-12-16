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

// ─────────────────────────────────────────────
// Llavero ACCESORIO adicional (el que se agrega aparte de la figura)
// Durante la promo cuesta lo de este año; cuando la promo termina
// pasa a su precio nuevo (no usa el aumento del 10 %).
// ─────────────────────────────────────────────
export const LLAVERO_ACCESORIO_DURANTE_PROMO = 7000;
export const LLAVERO_ACCESORIO_DESPUES_PROMO = 10000;

export const PRECIO_LLAVERO_ACCESORIO_ACTUAL = PROMO_ACTIVA
  ? LLAVERO_ACCESORIO_DURANTE_PROMO
  : LLAVERO_ACCESORIO_DESPUES_PROMO;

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
