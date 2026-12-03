import './styles/global.css';
import './styles/mobile.css';
import './styles/reveal.css';
import './styles/navclear.css';
import './styles/mobile-pass.css';
import './styles/clay.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);
