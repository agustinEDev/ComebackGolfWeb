import { Suspense, useSyncExternalStore } from 'react';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import SiFallaNada from '../ui/SiFallaNada';
import {
  loQueHaySobreLaSesion,
  suscribeALaSesion,
} from '../../services/sesionCompartida';
import { debeAceptarLosTerminos } from '../../domain/services/aceptacionDeTerminos';

// No hace falta para pintar: diferido, así no pesa en el arranque. Estático
// sumaba ~18 KB gzip (Rolldown juntaba el cliente de Sentry en su trozo)
const CuentaEnSegundoPlano = lazyWithRetry(
  () => import('./CuentaEnSegundoPlano'),
);

// Si hay alguien con sesión y puede usar la API (Términos aceptados). Se lee
// lo que ya sabe la sesión compartida, sin preguntar: en las páginas públicas
// no se pregunta por la sesión
const conCuentaUsable = () => {
  const { user } = loQueHaySobreLaSesion();
  return Boolean(user) && !debeAceptarLosTerminos(user);
};

/**
 * Monta lo que corre por detrás con sesión (web ADR-018): el idioma y la zona
 * de la cuenta, el número del icono y el token de los avisos. Depende de la
 * sesión, no de la ruta: en una página pública sigue montado (cambiar el
 * idioma ahí también llega a la cuenta) y navegar no lo vuelve a montar (ni
 * repite peticiones). Si falla (un trozo que no llega sin cobertura), no pinta
 * nada y la aplicación sigue.
 */
const MontajeDeLaCuenta = () => {
  const activo = useSyncExternalStore(suscribeALaSesion, conCuentaUsable);
  if (!activo) return null;
  return (
    <SiFallaNada>
      <Suspense fallback={null}>
        <CuentaEnSegundoPlano />
      </Suspense>
    </SiFallaNada>
  );
};

export default MontajeDeLaCuenta;
