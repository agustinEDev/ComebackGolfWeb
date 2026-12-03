/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SENTRY_DSN: string;
  readonly VITE_SENTRY_ENVIRONMENT: string;
  readonly VITE_SENTRY_TRACES_SAMPLE_RATE: string;
  readonly VITE_SENTRY_REPLAYS_SESSION_SAMPLE_RATE: string;
  readonly VITE_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE: string;
  readonly VITE_ENABLE_SESSION_REPLAY: string;
  readonly VITE_ENABLE_PERFORMANCE_MONITORING: string;
  readonly VITE_SENTRY_DEBUG: string;
  // El Services ID de Apple (ADR-016); sin él no hay botón de Apple
  readonly VITE_APPLE_SERVICES_ID?: string;
  readonly MODE: string;
  readonly DEV: boolean;
  readonly PROD: boolean;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// Configuracion inyectada en tiempo de ejecucion por entrypoint.sh en los
// despliegues en contenedor. No existe en el sitio estatico de produccion.
declare var APP_CONFIG: { API_BASE_URL?: string } | undefined;

// Safari en iOS: true si la página corre como aplicación añadida a la pantalla
// de inicio. No es estándar y fuera de iOS no existe (src/utils/standalone.js)
interface Navigator {
  readonly standalone?: boolean;
}
