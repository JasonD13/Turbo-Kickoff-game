import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths so the built game works from any folder or static host.
  base: './',
  server: {
    // Allow VS Code port-forwarding links (https://<id>-5173.<region>.devtunnels.ms)
    // so the game can be opened on a phone from anywhere, not only on home Wi-Fi.
    allowedHosts: ['.devtunnels.ms'],
  },
});
