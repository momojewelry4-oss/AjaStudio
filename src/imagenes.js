// Durante el desarrollo y en GitHub Pages las imágenes se leen de public.
// La vista previa HTML usa las mismas imágenes empaquetadas, sin depender de internet.
export function imagenUrl(nombre) {
  if (import.meta.env.VITE_DEMO === 'true') {
    const local=globalThis.__AJA_PREVIEW_IMAGENES?.[nombre];
    if (local) return local;
  }
  return import.meta.env.BASE_URL+'images/'+nombre;
}
