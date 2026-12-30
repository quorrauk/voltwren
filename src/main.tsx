import '@fontsource/atkinson-hyperlegible-next/latin-400.css';
import '@fontsource/atkinson-hyperlegible-next/latin-700.css';
import '@fontsource/atkinson-hyperlegible-mono/latin-400.css';
import '@fontsource/atkinson-hyperlegible-mono/latin-700.css';
import '@fontsource/opendyslexic/latin-400.css';
import '@fontsource/opendyslexic/latin-700.css';
import 'uplot/dist/uPlot.min.css';
import './styles.css';
import { render } from 'preact';
import { core } from './bridge';
import { startApp } from './state';
import { App } from './ui/App';
import { MonitorWindow } from './ui/Monitor';

if (import.meta.env.MODE === 'test') (await import('../tests/fake')).install();
await startApp();
render(core.window() === 'monitor' ? <MonitorWindow /> : <App />, document.getElementById('app')!);
