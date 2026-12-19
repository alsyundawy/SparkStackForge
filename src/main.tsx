import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
const existingCanonical = document.querySelector('link[rel="canonical"]');
if (existingCanonical) {
  existingCanonical.setAttribute('href', canonicalUrl);
} else {
  const link = document.createElement('link');
  link.setAttribute('rel', 'canonical');
  link.setAttribute('href', canonicalUrl);
  document.head.appendChild(link);
}

const existingOgUrl = document.querySelector('meta[property="og:url"]');
if (existingOgUrl) {
  existingOgUrl.setAttribute('content', canonicalUrl);
} else {
  const meta = document.createElement('meta');
  meta.setAttribute('property', 'og:url');
  meta.setAttribute('content', canonicalUrl);
  document.head.appendChild(meta);
}

createRoot(document.getElementById('root')!).render(<App />);
