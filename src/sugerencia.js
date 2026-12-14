import { CREDITOS_NORMALES, DIF_DURA, puntosDe, nivelDePuntos } from './carga.js';

// Arma un cuatrimestre sugerido entre las materias que ya se pueden cursar.
//   disponibles: [{ id, nombre, cred, cuat, dif }]
//   aristas:     correlativas entre materias sin aprobar [{ source, target }]
//   urgentes:    ids que bloquean a la materia del cuatrimestre siguiente
//   cadena:      ids de la cadena crítica
// Prioriza: lo que desbloquea más materias, la cadena crítica, lo atrasado respecto
// del plan, y después equilibra difícil/fácil sin pasarse de ~24 créditos.

const TOPE_CREDITOS = 24;
const MAX_DURAS = 2;

export function sugerirCuatrimestre({ disponibles, aristas, urgentes, cadena, minCred = 20 }) {
  const sale = {};
  aristas.forEach(e => { (sale[e.source] ||= []).push(e.target); });
  const memo = {};
  const dependientes = (id) => {
    if (memo[id]) return memo[id];
    const vistos = new Set();
    const visitar = (x) => (sale[x] || []).forEach(t => { if (!vistos.has(t)) { vistos.add(t); visitar(t); } });
    visitar(id);
    return (memo[id] = vistos.size);
  };

  const cuatMin = Math.min(...disponibles.map(m => m.cuat || 99));
  const candidatas = disponibles.map(m => {
    const motivos = [];
    let score = 0;
    if (urgentes.has(m.id)) { score += 4; motivos.push('desbloquea la materia del cuatrimestre siguiente'); }
    if (cadena.has(m.id)) { score += 3; motivos.push('está en la cadena crítica'); }
    const dep = dependientes(m.id);
    if (dep > 0) { score += Math.min(dep, 8) * 0.4; if (dep >= 3) motivos.push(`habilita ${dep} materias más adelante`); }
    // momento de la carrera: lo del plan más temprano va primero
    const atraso = (m.cuat || cuatMin) - cuatMin;
    score += Math.max(0, 4 - atraso) * 0.7;
    if (!m.cuat || atraso === 0) motivos.push('le toca ahora según el plan');
    return { ...m, score, motivos, dura: m.dif >= DIF_DURA, dependientes: dep };
  }).sort((a, b) => b.score - a.score || a.cuat - b.cuat);

  const elegidas = [];
  let cred = 0, duras = 0;
  const agregar = (m, nota) => {
    elegidas.push(nota ? { ...m, motivos: [...m.motivos, nota] } : m);
    cred += m.cred;
    if (m.dura) duras++;
  };

  // 1) por prioridad, con tope de créditos y de materias duras
  candidatas.forEach(m => {
    if (cred + m.cred > TOPE_CREDITOS) return;
    if (m.dura && duras >= MAX_DURAS) return;
    agregar(m);
  });

  // 2) si faltan créditos, completar con las más livianas que sobren (equilibra)
  if (cred < minCred) {
    candidatas
      .filter(m => !elegidas.includes(m) && !m.dura)
      .sort((a, b) => a.dif - b.dif)
      .forEach(m => {
        if (cred >= minCred || cred + m.cred > TOPE_CREDITOS) return;
        agregar(m, 'liviana: equilibra la carga');
      });
  }

  // 3) todavía corto: se permite una dura más, la de mayor prioridad
  if (cred < minCred) {
    candidatas.filter(m => !elegidas.includes(m) && m.dura).forEach(m => {
      if (cred >= minCred || cred + m.cred > TOPE_CREDITOS) return;
      agregar(m, 'se suma para llegar a los créditos');
    });
  }

  const puntos = Math.round(puntosDe(elegidas));
  return {
    materias: elegidas,
    cred,
    duras,
    puntos,
    nivel: nivelDePuntos(puntos),
    descartadas: candidatas.length - elegidas.length,
    normal: CREDITOS_NORMALES,
  };
}
