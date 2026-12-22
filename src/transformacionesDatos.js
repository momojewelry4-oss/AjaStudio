// Añade aquí únicamente fotografías comprobadas de la misma creación.
// Cada etapa apunta a public/images/. No es necesario rellenar las etapas que falten.
// Para incorporar un empaque o modelo del mismo pedido, añade una entrada con
// { etiqueta: 'Empaque listo para regalar', foto: 'transformaciones/archivo.webp' }.
const etapa = (etiqueta, archivo) => ({ etiqueta, foto: 'transformaciones/' + archivo + '.webp' });
const terminada = (foto) => ({ etiqueta: 'Figura terminada', foto });
const comparativo = (archivo) => etapa('Foto original y figura', archivo);
const mano = (archivo) => etapa('Tamaño en la mano', archivo);

export const TRANSFORMACIONES = {
  'perrito-beige': [
    comparativo('perrito-beige-comparativo'),
    terminada('galeria/perrito-beige-01.webp'),
  ],
  'llavero-bicolor': [
    etapa('Fotografía original', 'llavero-bicolor-referencia'),
    terminada('galeria/llavero-bicolor-01.webp'),
    { ...comparativo('llavero-bicolor-comparativo'), soloFicha: true },
  ],
  'perrito-cabezon': [
    comparativo('perrito-cabezon-comparativo'),
    terminada('galeria/perrito-cabezon-01.webp'),
  ],
  'gatito-tricolor': [
    comparativo('gatito-tricolor-comparativo'),
    terminada('galeria/gatito-tricolor-01.webp'),
  ],
  'pug': [
    comparativo('pug-comparativo'),
    terminada('galeria/pug-01.webp'),
  ],
  'parejita-rosa': [
    terminada('galeria/parejita-rosa-01.webp'),
    mano('parejita-rosa-en-mano'),
  ],
  'parejita-azul': [
    terminada('galeria/parejita-azul-01.webp'),
    mano('parejita-azul-en-mano'),
  ],
  'grado': [
    terminada('galeria/grado-01.webp'),
    mano('grado-en-mano'),
  ],
  'figura-amarilla': [
    terminada('galeria/figura-amarilla-01.webp'),
    mano('figura-amarilla-en-mano'),
  ],
  'figura-llavero': [
    terminada('galeria/figura-llavero-01.webp'),
    mano('figura-llavero-en-mano'),
  ],
  'perrito-dorado': [
    etapa('Durante la pintura', 'perrito-dorado-pintura'),
    terminada('galeria/perrito-dorado-01.webp'),
  ],
};

// Orden de las creaciones destacadas. Las demás etapas se ven al abrir su ficha.
export const DESTACADAS = [
  'llavero-bicolor', 'perrito-beige', 'gatito-tricolor', 'perrito-cabezon',
  'pug', 'parejita-rosa', 'grado', 'perrito-dorado',
];

// Ejemplos de diseño, no asociados a un pedido físico específico.
export const MODELOS = [
  etapa('Modelo digital de pelo rizado', 'modelo-personita-rizada'),
  etapa('Modelo digital con flequillo', 'modelo-personita-flequillo'),
];
