import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/anek-latin/wdth.css';
import './styles.css';
import App from './App.jsx';
import { serverApi } from './api.js';
import { createDemo } from './demo.js';

createRoot(document.getElementById('root')).render(<App api={__DEMO__ ? createDemo() : serverApi} />);
