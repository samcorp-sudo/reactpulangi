import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiUrl = env.VITE_PULANGI_API_URL || '';

  if (mode === 'production' && !apiUrl) {
    throw new Error(
      'VITE_PULANGI_API_URL must be set to the deployed Pulangi API URL for production builds.',
    );
  }

  return {
    plugins: [react()],
    define: {
      'import.meta.env.VITE_PULANGI_API_URL': JSON.stringify(apiUrl),
    },
    server: {
      port: 5174,
      strictPort: true,
      proxy: apiUrl
        ? undefined
        : {
            '/api': {
              target: 'http://127.0.0.1:8787',
              changeOrigin: true,
            },
          },
    },
    build: {
      rollupOptions: {
        input: {
          main: resolve(__dirname, 'index.html'),
          activities: resolve(__dirname, 'activities.html'),
          members: resolve(__dirname, 'members.html'),
        },
      },
    },
    css: {
      postcss: {
        plugins: [],
      },
    },
  };
});
