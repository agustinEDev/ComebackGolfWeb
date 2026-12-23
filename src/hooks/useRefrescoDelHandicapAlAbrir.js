import { useEffect, useEffectEvent } from 'react';
import { useAuth } from './useAuth';
import {
  lanzaElRefrescoAlAbrir,
  queRefrescoToca,
} from '../services/refrescoDeHandicap';

// El del día espera un rato al azar: tras un despliegue no salen todos a la vez
export const RETARDO_MAXIMO_MS = 20_000;

/**
 * El refresco del hándicap con la RFEG fuera del panel (21 dic 2026): tras
 * entrar por cualquier camino (correo, Google, Apple; web y app) y al abrir la
 * app con la sesión ya abierta, que se renueva sola y puede pasar semanas sin
 * un login. Solo lo lanzaba el login con correo y contraseña.
 *
 * Al montar (cuenta nueva o sesión recién confirmada), al volver a la app o la
 * pestaña y al volver la cobertura, con la sesión confirmada por el servidor: sin ella (la app abierta
 * sin red) el hándicap de «antes» no se sabe. El de entrar sale enseguida; el
 * del día, una vez al día y tras un retardo al azar que se cancela al
 * desmontar (cerrar sesión desmonta). Nadie lo espera; el panel recoge el
 * resultado como siempre. Lo monta `CuentaEnSegundoPlano`, sin depender de la
 * ruta.
 */
export const useRefrescoDelHandicapAlAbrir = () => {
  const { user, sinConfirmar } = useAuth();
  const cuenta = user?.id ?? null;
  const confirmada = !sinConfirmar;
  // El hándicap del momento en que se lanza, sin que cambiarlo lo relance
  const lanza = useEffectEvent(() =>
    lanzaElRefrescoAlAbrir({
      handicapDeAntes: user?.handicap ?? null,
      // Con la sesión confirmada (solo entonces se lanza) el usuario lo trae
      avisoDeAntes: user?.rfeg_record_pending === true,
    }),
  );
  useEffect(() => {
    if (!cuenta || !confirmada) return undefined;
    let espera = null;
    const intenta = () => {
      const toca = queRefrescoToca();
      if (toca === 'entrar') {
        clearTimeout(espera);
        espera = null;
        lanza();
      } else if (toca === 'dia' && espera === null) {
        espera = setTimeout(() => {
          espera = null;
          lanza();
        }, Math.random() * RETARDO_MAXIMO_MS);
      }
    };
    const alVolver = () => {
      if (globalThis.document.visibilityState === 'visible') intenta();
    };
    intenta();
    globalThis.document.addEventListener('visibilitychange', alVolver);
    // Y al volver la cobertura
    globalThis.addEventListener('online', intenta);
    return () => {
      clearTimeout(espera);
      globalThis.document.removeEventListener('visibilitychange', alVolver);
      globalThis.removeEventListener('online', intenta);
    };
  }, [cuenta, confirmada]);
};
