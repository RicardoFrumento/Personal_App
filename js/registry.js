// The single source of truth for which modules exist. Adding a module later
// means writing one folder and adding one import + one array entry here —
// nothing else in the app should need to change.

import shopping from '../modules/shopping/module.js';
import water from '../modules/water/module.js';
import reading from '../modules/reading/module.js';
import journal from '../modules/journal/module.js';
import expenses from '../modules/expenses/module.js';
import focus from '../modules/focus/module.js';
import gym from '../modules/gym/module.js';
import chess from '../modules/chess/module.js';
import lang from '../modules/lang/module.js';
import guitar from '../modules/guitar/module.js';
import chores from '../modules/chores/module.js';

const modules = [shopping, water, reading, journal, expenses, focus, gym, chess, lang, guitar, chores];

export default modules;
