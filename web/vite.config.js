import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Nodul IPFS local refuză cererile venite din browser (verifică Origin și User-Agent).
// Le trecem prin serverul Vite, care permite doar adăugarea de fișiere și doar din aplicația noastră.
const ipfsProxy = {
  '/ipfs-api/add': {
    target: 'http://127.0.0.1:5001',
    changeOrigin: true,
    rewrite: () => '/api/v0/add?cid-version=1&pin=true',
    bypass(req, res) {
      if (req.method === 'POST' && req.headers['sec-fetch-site'] === 'same-origin') return undefined;
      res.statusCode = 403;
      res.end();
      return false;
    },
    configure(proxy) {
      proxy.on('proxyReq', (request) => {
        for (const header of ['origin', 'referer', 'user-agent']) request.removeHeader(header);
      });
    },
  },
  '/ipfs-gateway': {
    target: 'http://127.0.0.1:8080',
    changeOrigin: true,
    rewrite: (path) => path.replace('/ipfs-gateway', '/ipfs'),
    configure(proxy) {
      // Conținutul vine de la oricine: dacă e deschis direct, nu are voie să ruleze cod.
      proxy.on('proxyRes', (response) => {
        response.headers['content-security-policy'] = 'sandbox';
      });
    },
  },
};

export default defineConfig({
  plugins: [react()],
  server: { proxy: ipfsProxy },
  preview: { proxy: ipfsProxy },
  test: { include: ['tests/unit/**/*.test.js'] },
});
