/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// L'interfaccia è scritta in JavaScript e registra i suoi moduli su window.GC.
interface Window {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  GC: any;
}
