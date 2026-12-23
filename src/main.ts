// Punto d'ingresso Vite. I moduli dell'interfaccia registrano le loro parti su window.GC:
// l'ordine degli import è quello di caricamento.
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import './styles.css';

import './store.js';
import './ui.js';
import './chart.js';
import './drafts.js';
import './scales.js';
import './pages/login.js';
import './pages/home.js';
import './pages/players.js';
import './pages/player.js';
import './pages/evaluations.js';
import './pages/injuries.js';
import './pages/report.js';
import './pages/settings.js';
import './pages/team.js';
import './pages/wellness.js';
import './pages/rpe.js';
import './files';
import './pdf';
import './public';
import './mail';
import { startSync } from './sync';
import './app.js';

startSync();
