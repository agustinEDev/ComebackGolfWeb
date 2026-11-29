// Lo primero: lo que se borra de la cuenta en un cierre duro (lo vigila
// composition/limpiezaAlCerrarLaSesion.test.js)
import './composition/limpiezaAlCerrarLaSesion';
// Antes de que nada lea el almacenamiento: lo guardado con las claves de antes del
// cambio de nombre pasa a las nuevas o se borra. La limpieza de arriba solo registra
// funciones, no lee nada al cargar
import './composition/clavesViejasAlArrancar';
// Y cómo responde la interfaz a lo que avisa el transporte (textos, avisos,
// Sentry, la página para volver): antes de que nada llame a la API
import './composition/interfazDelTransporte';
import './composition/caducidadAlArrancar';
import React from 'react';
import ReactDOM from 'react-dom/client';
import * as Sentry from '@sentry/react';
import App from './App.jsx';
import { startCapturingInstallPrompt } from './utils/installPromptCapture';
import { registerServiceWorker } from './utils/serviceWorkerRegistration';
import {
  instalarRecargaPorTrozoViejo,
  esElEcoDeLaRecarga,
} from './utils/recargaPorTrozoViejo';
import { sentryScrubbing } from './utils/sentryScrubbing';
import { sentrySampleRates } from './utils/sentrySampleRates';
import { whenAddressBarIsClean } from './utils/stripSecretsFromAddressBar';
// Solo por el efecto de módulo: anota si la aplicación arrancó en la portada
// antes de que React navegue a ningún sitio
import './utils/appStartup';
// La fuente se sirve desde la propia aplicación, no desde Google Fonts: así la
// IP de quien visita no llega a Google y la CSP no abre dominios ajenos.
// Montserrat variable, la de la marca: un fichero por alfabeto cubre todos los
// pesos (400 a 900). Cada hoja trae su `unicode-range`: el navegador solo baja
// el alfabeto que usa.
// Va aquí y no con `@import` en index.css: Tailwind incrusta esa hoja sin
// reescribir sus `url()`, y Vite no emitía los .woff2.
import '@fontsource-variable/montserrat';
import './index.css';
import './i18n'; // Import i18n initialization
import { arrancaElTema } from './utils/tema';
import { AuthProviderWithGlobalSync } from './contexts/AuthContext'; // v1.13.0: CSRF Protection

// Cuanto antes, mejor: Chrome dispara `beforeinstallprompt` nada más procesar
// el manifiesto, muy por delante del montaje de React (FE #334)
// Antes de pintar nada: el tema guardado, o el del sistema
arrancaElTema();

startCapturingInstallPrompt();

// Sustituye al registro que inyectaba el plugin: además de registrar, recarga
// cuando entra una versión nueva y la busca al volver a primer plano
registerServiceWorker();

// Y si aun así una pantalla diferida no carga porque la página sigue con el
// build viejo, una recarga trae el nuevo (issue 23 del Sentry del front)
instalarRecargaPorTrozoViejo();

// ============================================
// EARLY SENTRY INITIALIZATION
// ============================================
// Minimal early init to capture errors immediately (before heavy integrations load)
const sentryDsn = import.meta.env.VITE_SENTRY_DSN;
if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || 'development',
    release: `comebackgolf-web@${import.meta.env.VITE_APP_VERSION}`,
    // No integrations yet - will be added by lazy-loaded src/sentry.ts
    integrations: [],
    // Sample rates: no se pueden cambiar despues de init. Salen de un solo
    // sitio (FE #792): sin grabacion de sesiones al azar, todas las de error
    ...sentrySampleRates(),
    attachStacktrace: true,
    // Sin la IP de quien juega (FS-01): Sentry 11 pide por defecto a su
    // servidor que la deduzca de la conexión (`infer_ip: 'auto'`) en errores,
    // sesiones y spans. El id de la cuenta (`setUserContext`) sigue llegando.
    // Apagarlo quita también el user agent que Sentry deduce en spans, logs y
    // métricas (`infer_user_agent: 'never'`). Aceptado: los errores siguen
    // llevando el navegador, que va en sus cabeceras
    dataCollection: { userInfo: false },

    // El saneado de URLs va AQUI y no en sentry.ts (FE #385).
    // Aquel fichero carga dos segundos mas tarde y para entonces ya hay
    // cliente, asi que solo ejecuta su rama de `addIntegration`: sus ganchos
    // `beforeSend`/`beforeBreadcrumb` nunca llegan a registrarse. Lo que se
    // configura despues de esta llamada no filtra nada.
    //
    // Todos pasan `scrubUrl` por todo el texto de lo que sale (utils/
    // sentryScrubbing.js): las migas (tambien el from/to de las navegaciones)
    // y los spans sueltos, que con Sentry 11 viajan solos, sin transaccion.
    beforeBreadcrumb: sentryScrubbing.beforeBreadcrumb,
    beforeSendSpan: sentryScrubbing.beforeSendSpan,
  });

  // Las sesiones (una por visita, con o sin errores) salen sin el id de la cuenta ni
  // el navegador: no pasan por beforeSend ni por los procesadores (auditoría v2)
  Sentry.getClient()?.on(
    'beforeSendSession',
    sentryScrubbing.beforeSendSession,
  );

  // Los eventos -errores (con su Referer), transacciones y el de Replay con
  // su lista de URLs, que no pasa por `beforeSend`- pasan todos por los
  // procesadores de eventos: uno solo los cubre sin recorrerlos dos veces
  Sentry.addEventProcessor(sentryScrubbing.eventProcessor);
  // El eco del import cancelado mientras la página se recarga por un trozo
  // viejo: ya resuelto, no se manda. Lo demás, sí
  Sentry.addEventProcessor((evento) =>
    evento.exception?.values?.some((e) =>
      esElEcoDeLaRecarga({ message: e.value }),
    )
      ? null
      : evento,
  );
}

// ============================================
// LAZY LOAD HEAVY SENTRY INTEGRATIONS
// ============================================
// Load heavy integrations (BrowserTracing, Replay, Feedback) after 2 seconds or on error
// This reduces initial bundle size while still capturing early errors
let sentryIntegrationsLoaded = false;

const loadSentryIntegrations = () => {
  if (sentryIntegrationsLoaded) return;
  sentryIntegrationsLoaded = true;

  // Replay graba el href de la pagina al empezar, sin pasar por ningun gancho:
  // con un token en la barra se espera a que la pagina lo quite
  whenAddressBarIsClean(() => {
    import('./sentry').catch((error) => {
      console.warn('⚠️ Failed to load Sentry integrations:', error);
    });
  });
};

// Load after 2 seconds
setTimeout(loadSentryIntegrations, 2000);

// Also load immediately if there's an error
window.addEventListener('error', loadSentryIntegrations, { once: true });
window.addEventListener('unhandledrejection', loadSentryIntegrations, {
  once: true,
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProviderWithGlobalSync>
      {/* Las notificaciones se montan dentro de App: su posición depende de si
          la navegación inferior está visible, y esa condición solo se conoce
          allí (FE #322) */}
      <App />
    </AuthProviderWithGlobalSync>
  </React.StrictMode>,
);
