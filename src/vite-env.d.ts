/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_NEON_AUTH_URL: string;
  readonly VITE_PULANGI_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
