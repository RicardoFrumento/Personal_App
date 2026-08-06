// The single source of truth for which modules exist. Adding a module later
// means writing one folder and adding one import + one array entry here —
// nothing else in the app should need to change.

const modules = [
  // e.g. (await import('../modules/water/module.js')).default,
];

export default modules;
