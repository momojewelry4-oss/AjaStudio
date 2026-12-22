// Añade aquí únicamente fotografías comprobadas de la misma creación.
// Cada etapa apunta a public/images/. No es necesario rellenar las etapas que falten.
// Para incorporar un empaque o modelo del mismo pedido, añade una entrada con
// { etiqueta: 'Empaque listo para regalar', foto: 'transformaciones/archivo.webp' }.
const etapa = (etiqueta, archivo) => ({ etiqueta, foto: 'transformaciones/' + archivo + '.webp' });
const terminada = (foto) => ({ etiqueta: 'Figura terminada', foto });
const referencia = (archivo) => etapa('Fotografía original', archivo + '-referencia');
const mini = (foto) => ({ etiqueta: 'Su versión mini', foto });
const mano = (archivo) => etapa('Tamaño en la mano', archivo);

export const TRANSFORMACIONES = {
  'abrazo-familiar': [
    referencia('abrazo'),
    mini('transformaciones/abrazo-mini.webp'),
  ],
  'perrito-recostado': [
    referencia('mila'),
    mini('transformaciones/mila-mini.webp'),
  ],
  'perrito-orejas': [
    referencia('sasha'),
    mini('transformaciones/sasha-mini.webp'),
  ],
  'llavero-buddy': [
    referencia('buddy'),
    mini('transformaciones/buddy-mini.webp'),
  ],
  'llavero-frida': [
    referencia('frida'),
    mini('transformaciones/frida-mini.webp'),
  ],

  'perrito-beige': [
    referencia('perrito-beige'),
    mini('galeria/perrito-beige-01.webp'),
  ],
  'llavero-bicolor': [
    referencia('llavero-bicolor'),
    mini('galeria/llavero-bicolor-01.webp'),
  ],
  'perrito-cabezon': [
    referencia('perrito-cabezon'),
    mini('galeria/perrito-cabezon-01.webp'),
  ],
  'gatito-tricolor': [
    referencia('gatito-tricolor'),
    mini('galeria/gatito-tricolor-01.webp'),
  ],
  'pug': [
    referencia('pug'),
    mini('galeria/pug-01.webp'),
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

// Solo destacamos los casos con referencia y miniatura comprobadas.
// Las demás creaciones siguen en la galería y sus etapas se ven al abrir su ficha.
export const DESTACADAS = [
  'llavero-bicolor', 'perrito-beige', 'gatito-tricolor', 'perrito-cabezon',
  'pug', 'abrazo-familiar', 'perrito-recostado', 'perrito-orejas',
  'llavero-buddy', 'llavero-frida',
];

// Ejemplos de diseño, no asociados a un pedido físico específico.
export const MODELOS = [
  etapa('Modelo digital de pelo rizado', 'modelo-personita-rizada'),
  etapa('Modelo digital con flequillo', 'modelo-personita-flequillo'),
];
