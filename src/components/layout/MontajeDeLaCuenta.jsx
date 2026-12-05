import { useEffect, useState, useSyncExternalStore } from 'react';
import { cargarConReintento } from '../../utils/lazyWithRetry';
import SiFallaNada from '../ui/SiFallaNada';
import {
  loQueHaySobreLaSesion,
  suscribeALaSesion,
} from '../../services/sesionCompartida';
import { debeAceptarLosTerminos } from '../../domain/services/aceptacionDeTerminos';

// No hace falta para pintar: se descarga aparte, así no pesa en el arranque.
// Estático sumaba ~18 KB gzip (Rolldown juntaba el cliente de Sentry en su
// trozo). A mano y no con `lazy`: React guarda la promesa rechazada de un
// `lazy`, y volver a probar al volver la red daría el mismo fallo (CodeRabbit #5)
const descargaLaCuenta = () =>
  cargarConReintento(() => import('./CuentaEnSegundoPlano'));

// Si hay alguien con sesión y puede usar la API (Términos aceptados). Se lee
// lo que ya sabe la sesión compartida, sin preguntar: en las páginas públicas
// no se pregunta por la sesión
const cuentaUsable = () => {
  const { user } = loQueHaySobreLaSesion();
  return user && !debeAceptarLosTerminos(user) ? (user.id ?? '') : null;
};

/**
 * Monta lo que corre por detrás con sesión (web ADR-018): el idioma y la zona
 * de la cuenta, el número del icono y el token de los avisos. Depende de la
 * sesión, no de la ruta: en una página pública sigue montado (cambiar el
 * idioma ahí también llega a la cuenta) y navegar no lo vuelve a montar (ni
 * repite peticiones).
 *
 * Si falla (la descarga sin cobertura, o al pintarse), no pinta nada y la
 * aplicación sigue; al volver la red se vuelve a probar. Lo que ya se
 * descargó no se descarga otra vez. Una cuenta nueva empieza de cero.
 */
const MontajeDeLaCuenta = () => {
  const cuenta = useSyncExternalStore(suscribeALaSesion, cuentaUsable);
  // El componente descargado, dentro de un objeto (un componente en el estado
  // se tomaría por una función que actualiza)
  const [descargado, setDescargado] = useState(null);
  const [intento, setIntento] = useState(0);
  // De qué cuenta es el fallo: otra cuenta empieza de cero
  const [falloDe, setFalloDe] = useState(null);
  const fallo = falloDe !== null && falloDe === cuenta;

  useEffect(() => {
    if (cuenta === null || descargado || fallo) return undefined;
    let vivo = true;
    descargaLaCuenta().then(
      (modulo) => {
        if (vivo) setDescargado({ Componente: modulo.default });
      },
      () => {
        if (vivo) setFalloDe(cuenta);
      },
    );
    return () => {
      vivo = false;
    };
  }, [cuenta, descargado, fallo, intento]);

  useEffect(() => {
    if (!fallo) return undefined;
    const alVolverLaRed = () => {
      setFalloDe(null);
      setIntento((n) => n + 1);
    };
    globalThis.addEventListener('online', alVolverLaRed);
    return () => globalThis.removeEventListener('online', alVolverLaRed);
  }, [fallo]);

  if (cuenta === null || !descargado || fallo) return null;
  const { Componente } = descargado;
  return (
    <SiFallaNada
      key={`${cuenta}:${intento}`}
      alFallar={() => setFalloDe(cuenta)}
    >
      <Componente />
    </SiFallaNada>
  );
};

export default MontajeDeLaCuenta;
