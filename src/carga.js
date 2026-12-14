// Carga de un cuatrimestre = suma del esfuerzo de todas sus materias.
// Lo normal son ~24 créditos; lo que importa es el equilibrio: muchas materias
// difíciles juntas pesan más de lo que suman por separado.

// Peso del esfuerzo según la dificultad promedio de la materia (1 a 5)
export const pesoDificultad = (d) => 0.35 + 0.65 * Math.pow(d / 3, 1.5);

export const CREDITOS_NORMALES = 24;
export const DIF_DURA = 4; // desde acá una materia cuenta como "dura"

export const NIVELES_CARGA = [
  { texto: 'Baja', color: '#2e7d4f' },
  { texto: 'Media', color: '#c9a227' },
  { texto: 'Alta', color: '#d9731f' },
  { texto: 'Muy alta', color: '#d23b3b' },
];

export const nivelDePuntos = (p) => (p < 16 ? 0 : p < 26 ? 1 : p < 33 ? 2 : 3);

// lista: [{ cred, dif }] con dif = promedio (contenidos + aprobar) / 2
export const puntosDe = (lista) => {
  const base = lista.reduce((acc, m) => acc + Math.max(m.cred, 1.5) * pesoDificultad(m.dif), 0);
  // a partir de la tercera materia dura el cuatrimestre se vuelve desparejo
  const duras = lista.filter(m => m.dif >= DIF_DURA).length;
  return base + 2 * Math.max(0, duras - 2);
};
