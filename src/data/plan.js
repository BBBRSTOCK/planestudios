// Plan de estudios de Ingeniería Civil (C23), armado a partir de la API de CEITBA.
//
// plan-c23.json es una copia de lo que devuelve la API: código, nombre, créditos,
// año y cuatrimestre, correlativas y créditos requeridos. Lo que la API no
// publica (rama, esencial, evaluación, categoría de las electivas) vive en
// overlay.js y se cruza por código.
//
// Para actualizar el plan alcanza con reemplazar plan-c23.json: las materias
// nuevas aparecen solas y las que cambiaron de cuatrimestre, créditos o
// correlativas se actualizan sin tocar código.

import plan from './plan-c23.json';
import { overlayMaterias, nombreCorto, categoriaElectiva, ordenCategorias } from './overlay.js';

export const planInfo = {
  plan: plan.plan,
  carrera: plan.carrera,
  fuente: plan.fuente,
  sincronizado: plan.sincronizado,
};

const deAnoYCuatrimestre = (year, semester) => (year - 1) * 2 + semester;

const basicas = plan.materias.filter(m => m.section !== 'Electivas');
const electivas = plan.materias.filter(m => m.section === 'Electivas');

const reqElectivas = plan.requisitos.find(r => r.section === 'Electivas');
export const CREDITOS_ELECTIVAS_REQ = reqElectivas?.credits ?? 0;

// Valores para una materia que la API trae y overlay.js todavía no conoce
const OVERLAY_POR_DEFECTO = { rama: 'BASICAS', ev: { p: 0, tp: 0, f: false, pro: false } };

export const listaMaterias = [
  ...basicas.map(m => {
    const extra = overlayMaterias[m.id] || OVERLAY_POR_DEFECTO;
    return {
      id: m.id,
      cuat: deAnoYCuatrimestre(m.year, m.semester),
      nombre: nombreCorto[m.id] || m.name,
      cred: m.credits,
      ...(extra.esencial ? { esencial: true } : {}),
      ...(m.creditsRequired ? { reqCred: m.creditsRequired } : {}),
      rama: extra.rama,
      ev: extra.ev,
      nueva: !overlayMaterias[m.id],
    };
  }),
  // Nodo que abre el panel de electivas, al final de la carrera
  {
    id: 'ELEC',
    cuat: reqElectivas ? deAnoYCuatrimestre(reqElectivas.year, reqElectivas.semester) : 10,
    nombre: 'Electivas',
    cred: 0,
    rama: 'ELECTIVA',
    esHub: true,
  },
];

export const correlativasBase = basicas.flatMap(m =>
  (m.prerequisites || []).map(source => ({ source, target: m.id, id: `e-${source}-${m.id}` }))
);

export const TOTAL_CREDITOS_CARRERA =
  basicas.reduce((acc, m) => acc + m.credits, 0) + CREDITOS_ELECTIVAS_REQ;

// --- Electivas ---
const CATEGORIA_NUEVA = 'Otras';

export const electivasCatalogo = electivas.map(m => ({
  id: m.id,
  nombre: m.name,
  cred: m.credits,
  categoria: categoriaElectiva[m.id] || CATEGORIA_NUEVA,
  ...(m.creditsRequired ? { reqCred: m.creditsRequired } : {}),
  ...(m.prerequisites?.length ? { corr: m.prerequisites } : {}),
  nueva: !categoriaElectiva[m.id],
}));

const categoriasUsadas = new Set(electivasCatalogo.map(e => e.categoria));
export const categoriasElectivas = [
  ...ordenCategorias.filter(c => categoriasUsadas.has(c)),
  ...[...categoriasUsadas].filter(c => !ordenCategorias.includes(c)),
];

export const electivaPorId = Object.fromEntries(electivasCatalogo.map(e => [e.id, e]));

// Materias que están en la API y todavía no tienen rama/categoría asignada.
// Sirve para detectar rápido qué completar después de actualizar el plan.
export const materiasSinClasificar = [
  ...listaMaterias.filter(m => m.nueva).map(m => m.id),
  ...electivasCatalogo.filter(e => e.nueva).map(e => e.id),
];

// --- Catálogo completo (obligatorias + electivas) para la pantalla de Gestión ---
const nombreOficial = Object.fromEntries(plan.materias.map(m => [m.id, m.name]));

export const catalogoCompleto = [
  ...listaMaterias.filter(m => !m.esHub).map(m => ({
    id: m.id,
    nombre: nombreOficial[m.id] || m.nombre,
    cuat: m.cuat,
    cred: m.cred,
    rama: m.rama,
    ev: m.ev,
    reqCred: m.reqCred || 0,
    corr: correlativasBase.filter(e => e.target === m.id).map(e => e.source),
    tipo: 'Obligatoria',
  })),
  ...electivasCatalogo.map(e => ({
    id: e.id,
    nombre: e.nombre,
    cuat: null,
    cred: e.cred,
    rama: 'ELECTIVA',
    categoria: e.categoria,
    ev: null,
    reqCred: e.reqCred || 0,
    corr: e.corr || [],
    tipo: 'Electiva',
  })),
];

export const nombrePorId = nombreOficial;
