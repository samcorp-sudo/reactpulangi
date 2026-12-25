import { defineConfig } from '@neon/config/v1';

export default defineConfig({
  functions: {
    pulangi: {
      name: 'REACT Pulangi API',
      source: 'src/server/index.ts',
      env: {
        PULANGI_ALLOWED_ORIGINS: {
          value: process.env.PULANGI_ALLOWED_ORIGINS,
          required: true,
        },
        PULANGI_VAPID_PUBLIC_KEY: {
          value: process.env.PULANGI_VAPID_PUBLIC_KEY,
          required: true,
        },
        PULANGI_VAPID_PRIVATE_KEY: {
          value: process.env.PULANGI_VAPID_PRIVATE_KEY,
          required: true,
        },
        PULANGI_VAPID_SUBJECT: {
          value: process.env.PULANGI_VAPID_SUBJECT,
          required: true,
        },
      },
    },
  },
});
