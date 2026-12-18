import { useEffect, useState } from 'react';

// ═════════════════════════════════════════════════════════════
// ✏️ CONFIGURACIÓN DEL CALENDARIO  ←←← CAMBIA AQUÍ (si hace falta)
// ─────────────────────────────────────────────────────────────
// URL_DIAS_BLOQUEADOS: dirección de tu Apps Script (la misma que
//   usa el cotizador para guardar pedidos). De ahí la página lee la
//   pestaña "Bloqueados" de tu hoja de Google. Si la dejas vacía ('')
//   el calendario funciona igual, solo que sin días bloqueados.
//
// TRABAJA_SABADOS: pon true si los sábados cuentan como día de trabajo.
// ═════════════════════════════════════════════════════════════
export const URL_DIAS_BLOQUEADOS =
  'https://script.google.com/macros/s/AKfycbyUgCgpTFQCg6hOeSTioFLHsIbyYtfKmt6zcz5-IUoGQtp03_aHv-gs3z0rePdkuBnUdA/exec';
export const TRABAJA_SABADOS = false;
// ═════════════════════════════════════════════════════════════

// Festivos de Colombia (no cuentan como días hábiles).
// Formato AAAA-MM-DD. Puedes agregar más líneas cuando haga falta.
const FESTIVOS = [
  // 2026
  '2026-12-08', '2026-12-25',
  // 2027
  '2027-01-01', '2027-01-11', '2027-03-22', '2027-03-25', '2027-03-26',
  '2027-05-01', '2027-05-10', '2027-05-31', '2027-06-07', '2027-07-05',
  '2027-07-20', '2027-08-07', '2027-08-16', '2027-10-18', '2027-11-01',
  '2027-11-15', '2027-12-08', '2027-12-25',
];

const FESTIVOS_SET = new Set(FESTIVOS);

// ─────────────────────────────────────────────
// Utilidades de fechas (todas trabajan con la fecha local)
// ─────────────────────────────────────────────
const dos = (n) => String(n).padStart(2, '0');

// Date → "2026-12-24"
export const aClave = (f) =>
  `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`;

// "2026-12-24" → Date
export const deClave = (clave) => {
  const [a, m, d] = clave.split('-').map(Number);
  return new Date(a, m - 1, d);
};

// Hoy, sin hora
export const hoy = () => {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
};

export const sumarDias = (f, n) =>
  new Date(f.getFullYear(), f.getMonth(), f.getDate() + n);

// "jueves, 24 de diciembre"
export const textoFecha = (f) =>
  f.toLocaleDateString('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

export const esFestivo = (f) => FESTIVOS_SET.has(aClave(f));

// ¿Se trabaja este día? (no domingo, no festivo, no bloqueado)
export function esDiaDeTrabajo(f, bloqueados) {
  const dia = f.getDay();
  if (dia === 0) return false;
  if (dia === 6 && !TRABAJA_SABADOS) return false;
  if (esFestivo(f)) return false;
  if (bloqueados.has(aClave(f))) return false;
  return true;
}

// Fecha en que estaría lista la entrega si el anticipo se paga en "inicio"
// y la producción dura "dias" días hábiles.
export function fechaDeEntrega(inicio, dias, bloqueados) {
  let fecha = inicio;
  let contados = 0;
  let vueltas = 0;

  while (contados < dias && vueltas < 500) {
    fecha = sumarDias(fecha, 1);
    vueltas += 1;
    if (esDiaDeTrabajo(fecha, bloqueados)) contados += 1;
  }

  return fecha;
}

// Último día en que se puede pagar el anticipo para recibir a tiempo.
// Devuelve null si ya no alcanza.
export function ultimoDiaDePago(elegida, dias, bloqueados) {
  const inicio = hoy();

  for (let f = elegida; f >= inicio; f = sumarDias(f, -1)) {
    if (fechaDeEntrega(f, dias, bloqueados) <= elegida) return f;
  }

  return null;
}

// ─────────────────────────────────────────────
// Lectura de los días bloqueados desde tu Apps Script
// (viene como una lista de fechas: ["2026-12-24", ...])
// ─────────────────────────────────────────────
const FORMATO_CLAVE = /^\d{4}-\d{2}-\d{2}$/;

// Carga los días bloqueados al abrir la página
export function useDiasBloqueados() {
  const [bloqueados, setBloqueados] = useState(() => new Set());

  useEffect(() => {
    if (import.meta.env.VITE_DEMO === 'true' || !URL_DIAS_BLOQUEADOS) return undefined;

    let cancelado = false;

    fetch(URL_DIAS_BLOQUEADOS)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('sin datos'))))
      .then((datos) => {
        const lista = Array.isArray(datos.bloqueados) ? datos.bloqueados : [];
        if (!cancelado) {
          setBloqueados(new Set(lista.filter((c) => FORMATO_CLAVE.test(c))));
        }
      })
      .catch(() => {
        // Si no se puede leer la hoja, el calendario sigue sin bloqueos
      });

    return () => {
      cancelado = true;
    };
  }, []);

  return bloqueados;
}