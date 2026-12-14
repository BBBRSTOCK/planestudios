// Dificultad estimada de cada materia, de 1 (muy baja) a 5 (muy alta):
//   [contenidos, aprobar]
// - contenidos: qué tan densa/abstracta es la materia en sí.
// - aprobar: qué tan difícil es sacarla (cantidad y exigencia de parciales,
//   TP y final, y cuánta gente la recursa).
//
// Es una ESTIMACIÓN general, no un dato oficial: se puede corregir desde la
// pantalla de Gestión (queda guardado en el navegador) o editando este archivo.

export const DIFICULTAD_POR_DEFECTO = [3, 3];

export const dificultadBase = {
  // --- Obligatorias ---
  '12.67': [3, 3], // Química General
  '71.58': [2, 2], // Informática General
  '92.01': [4, 5], // Análisis Matemático I
  '93.18': [4, 4], // Álgebra Lineal
  '94.33': [1, 1], // Tecnología y Sociedad
  '16.55': [2, 2], // Biología
  '31.08': [2, 3], // Sistemas de Representación
  '67.04': [1, 1], // Introducción a la temática social
  '71.90': [1, 1], // Certificaciones tecnológicas
  '92.02': [4, 5], // Análisis Matemático II
  '93.41': [4, 4], // Física I
  '67.02': [3, 4], // Estática
  '92.03': [4, 5], // Análisis Matemático III
  '93.24': [3, 3], // Probabilidad y Estadística
  '93.42': [4, 4], // Física II
  '94.51': [1, 1], // Inglés I
  '31.22': [4, 4], // Mecánica de Fluidos
  '67.01': [2, 2], // Tecnología de materiales
  '67.03': [4, 4], // Resistencia de Materiales
  '93.43': [4, 4], // Física III
  '11.15': [2, 2], // Organización Industrial
  '67.05': [2, 3], // Tecnología del Hormigón
  '67.06': [3, 3], // Construcciones
  '67.08': [4, 4], // Análisis Estructural
  '93.07': [3, 2], // Métodos Numéricos
  '94.43': [1, 1], // Metodología del Diseño
  '46.21': [2, 2], // Geología I
  '67.07': [3, 3], // Geotopografía
  '67.09': [3, 3], // Instalaciones
  '67.10': [4, 4], // Hormigón I
  '94.44': [2, 2], // Proyecto Interdisciplinario
  '94.52': [1, 1], // Inglés II
  '61.27': [2, 2], // Análisis de Coyuntura Económica
  '61.31': [2, 3], // Derecho para Ingenieros
  '67.11': [2, 2], // Evaluación de Impacto Ambiental y Social
  '67.12': [4, 4], // Geotecnia
  '67.13': [3, 3], // Hidrología y obras hidráulicas
  '67.14': [4, 4], // Hormigón II
  '67.15': [2, 2], // Planeamiento territorial y urbano
  '67.16': [3, 3], // Vías de Comunicación
  '67.17': [2, 2], // Higiene y Seguridad en Obras Civiles
  '17.20': [3, 2], // Agua y Efluentes Líquidos
  '67.18': [4, 3], // Proyecto Final
  '67.19': [4, 3], // Cimentaciones
  '67.20': [4, 3], // Estructuras Metálicas y de Madera
  '67.21': [3, 3], // Organización y conducción de obras
  '67.22': [2, 2], // Auditorías ambientales
  '94.65': [2, 1], // Práctica Profesional Supervisada

  // --- Electivas ---
  '10.07': [1, 1], // Creatividad
  '10.08': [2, 2], // Energías Renovables
  '10.09': [1, 1], // Formación para Emprendedores
  '10.12': [2, 2], // Energías Convencionales
  '11.05': [2, 2], // Calidad
  '11.19': [2, 2], // Prototipado e Impresión 3D
  '11.39': [2, 2], // Marketing
  '11.46': [2, 2], // Planeamiento Estratégico
  '11.73': [3, 3], // Teoría de la Decisión
  '11.76': [2, 2], // Gestión de Calidad
  '11.84': [2, 2], // Gestión de Proyectos
  '11.89': [3, 3], // Formulación y Evaluación de Proyectos
  '16.04': [2, 1], // Neurociencias y Desarrollo Productivo
  '25.63': [4, 3], // Redes Neuronales
  '25.64': [4, 3], // Deep Learning
  '25.66': [3, 3], // Acústica para Ingenieros
  '25.69': [2, 2], // Introducción a la Investigación
  '46.82': [3, 3], // Evaluación de Proyectos
  '47.87': [2, 2], // Desarrollo de Negocios
  '61.04': [2, 2], // Sistema Monetario y Financiero en Argentina
  '61.09': [3, 3], // Economía Empresaria
  '61.16': [3, 3], // Introducción a las Finanzas
  '61.50': [3, 3], // Finanzas de la Empresa
  '67.23': [2, 2], // Sustentabilidad y eficiencia energética
  '68.99': [1, 1], // Introducción a la Ciencia de Ciudades
  '71.22': [3, 3], // Sistemas de Inteligencia Artificial
  '71.59': [4, 4], // Estructura de Datos y Programación
  '71.88': [3, 3], // Gestión de Datos
  '81.59': [2, 2], // Gestión de Servicios
  '92.04': [5, 5], // Análisis Matemático IV
  '92.07': [5, 5], // Análisis Matemático V
  '92.20': [1, 1], // Representación Gráfica para Ingeniería Civil
  '92.97': [3, 3], // Complementos de Matemática V
  '93.75': [4, 3], // Métodos Numéricos Avanzados
  '94.40': [2, 2], // Estructura de las Organizaciones
  '94.42': [1, 2], // Comunicación Estratégica
  '94.61': [2, 3], // Filosofía
  '94.62': [2, 2], // Ética en los Negocios
};
