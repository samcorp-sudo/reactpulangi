import { defineConfig } from '@neon/config/v1';

export default defineConfig({
  auth: true,
  functions: {
    pulangi: {
      name: 'REACT Pulangi API',
      source: 'src/server/index.ts',
      env: {
        PULANGI_ALLOWED_ORIGINS:
          process.env.PULANGI_ALLOWED_ORIGINS ??
          'http://localhost:5174,http://127.0.0.1:5174',
      },
    },
  },
});
