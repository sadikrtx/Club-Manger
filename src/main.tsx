import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {initAutoUpdateAndVersionCheck} from './lib/appVersion.ts';

initAutoUpdateAndVersionCheck();

createRoot(document.getElementById('root')!).render(<App />);
