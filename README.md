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
