import '@fontsource-variable/inter';
import { createRoot } from 'react-dom/client';
import createCache from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import { theme } from './theme.js';
import App from './App.jsx';
import { api } from './util.js';
export const nonce = document.querySelector('meta[name=csp-nonce]').content;
const cache = createCache({ key: 'mui', nonce });
const k = location.hash.match(/^#([\w-]{20,})$/); let loginError = '';
if (k) { history.replaceState(null, '', '/'); try { await api('/api/login', { code: k[1] }); } catch (e) { loginError = e.message; } }
createRoot(document.getElementById('root')).render(<CacheProvider value={cache}><ThemeProvider theme={theme} defaultMode="system"><CssBaseline /><App loginError={loginError} nonce={nonce} /></ThemeProvider></CacheProvider>);
