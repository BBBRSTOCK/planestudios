# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is enabled on this template. See [this documentation](https://react.dev/learn/react-compiler) for more information.

Note: This will impact Vite dev & build performances.

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Actualizar el plan desde CEITBA

El plan sale de `src/data/plan-c23.json`, una copia de lo que devuelve CEITBA
para el plan C23. Cuando el usuario diga **"actualiza el plan"**:

1. Traer el plan con `get_plan_subjects` (plan `C23`, `limit` 200) del conector de CEITBA.
2. Comparar contra `src/data/plan-c23.json` y anotar qué cambió: materias nuevas o
   dadas de baja, cuatrimestre, créditos, correlativas, créditos requeridos, nombres.
3. Reemplazar `plan-c23.json` conservando su formato (campos `id`, `name`, `credits`,
   `year`, `semester`, `section`, `prerequisites`, `creditsRequired`) y la fecha de `sincronizado`.
4. Las materias nuevas que no estén en `src/data/overlay.js` entran como "Ciencias Básicas"
   y las electivas nuevas como "Otras": asignarles rama o categoría si corresponde.
5. `npm run lint && npm run build`, commit, push y `vercel --prod --yes`.

La conexión es a través de la sesión de Claude, no del sitio: la web no consulta
CEITBA por su cuenta.

## Pantalla de Gestión, dificultad y tarjetas propias

- **📋 Gestión** (botón arriba a la derecha): tabla con todas las materias (obligatorias y electivas), correlativas, créditos, parciales/TP/final, dificultad y estado. Parciales, TP y dificultad se editan en la tabla y se guardan en el navegador (`ev-v1`, `dif-v1`); hay botón para exportar CSV.
- **Dificultad**: `src/data/dificultad.js` guarda una estimación `[contenidos, aprobar]` de 1 a 5 por código. Es una estimación general, no un dato oficial. El encabezado de cada cuatrimestre del mapa calcula la dificultad con las materias que tenga puestas (promedio ponderado por créditos, ajustado por carga).
- **Vencimiento**: en el detalle de cada materia se carga la fecha de cursada aprobada y los llamados usados (máx. 3). La cursada vence al año (`src/vencimiento.js`).
- **Cadena crítica** (violeta): la secuencia de correlativas pendientes más larga. **Recuadro rojo**: materia que habilita el cuatrimestre inmediato siguiente. **⚠ antes de su correlativa**: tarjeta ubicada en un cuatrimestre anterior o igual al de su correlativa.
- **+ PERSONAL**: tarjetas propias (trabajo, proyecto externo, etc.) con color y estilo a elección; no suman créditos (`personal-v1`).
