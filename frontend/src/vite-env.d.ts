/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string
  readonly VITE_DEMO_TOKENS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
