import './styles.css';
import { Game } from './game.js';

const game = new Game(document.getElementById('app'));
game.start();
if (import.meta.env.DEV || location.search.includes('debug')) window.game = game; // handy for debugging in the console
