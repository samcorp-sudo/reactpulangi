import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/server/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url:
      process.env.DATABASE_URL_UNPOOLED ??
      'postgres://invalid:invalid@127.0.0.1:1/invalid',
  },
});
