import { useEffect } from 'react';
import i18n from 'i18next';
import { useAuth } from './useAuth';
import { updateAccountPreferencesUseCase } from '../composition';
import {
  decideElIdioma,
  normalizaIdioma,
  zonaQueGuardar,
} from '../domain/services/preferenciasDeLaCuenta';
import {
  conocePreferencias,
  corrigePreferencias,
  preferenciasConocidas,
  preferenciasDelUsuario,
} from '../services/preferenciasConocidas';

/** Lo que se espera sin más cambios antes de guardar el idioma elegido (B3). */
export const ESPERA_DEL_IDIOMA_MS = 1_000;

/**
 * La zona horaria del dispositivo, o null si el navegador no la da.
 * @returns {string|null}
 */
export const zonaDelDispositivo = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
};

/** Mandarlo sin esperar: si falla, la interfaz sigue como está y no se avisa. */
const guarda = (preferencias) =>
  updateAccountPreferencesUseCase.execute(preferencias);

/**
 * Lleva a la cuenta lo que falta (CodeRabbit #10): el idioma deseado si no es
 * el que tiene, y la zona pendiente. Una petición a la vez, en orden: una
 * vieja que falla no deshace una nueva que fue bien, y al acabar se mira si
 * entretanto se eligió otro. Lo que falla no se reintenta solo (la zona,
 * nunca); el siguiente cambio de idioma lo vuelve a mandar.
 * @param {string} cuenta
 */
const sincroniza = (cuenta) => {
  const conocidas = preferenciasConocidas();
  if (conocidas?.cuenta !== cuenta || conocidas.enVuelo) return;
  const idioma =
    conocidas.deseado && conocidas.deseado !== conocidas.idioma
      ? conocidas.deseado
      : null;
  const zona = conocidas.zonaPorMandar ?? null;
  if (!idioma && !zona) return;
  corrigePreferencias(cuenta, { enVuelo: true, zonaPorMandar: null });
  guarda({
    ...(idioma ? { language: idioma } : {}),
    ...(zona ? { timeZone: zona } : {}),
  }).then(
    () => {
      // Lo mandado es lo que la cuenta tiene ahora (la API lo devuelve igual)
      corrigePreferencias(cuenta, {
        enVuelo: false,
        ...(idioma ? { idioma } : {}),
      });
      // Si entretanto se eligió otro, va ahora, en orden
      sincroniza(cuenta);
    },
    () => {
      corrigePreferencias(cuenta, { enVuelo: false });
      // Si entretanto se eligió otro idioma, ese sí se manda
      if (preferenciasConocidas()?.deseado !== idioma) sincroniza(cuenta);
    },
  );
};

/**
 * El idioma y la zona de la cuenta (API ADR-064, web ADR-018), con la sesión
 * ya confirmada por el servidor. Lo monta `CuentaEnSegundoPlano`, que monta
 * `MontajeDeLaCuenta` mientras hay sesión, también en las páginas públicas:
 *
 * 1. Al entrar o al recuperar la sesión, una vez por cuenta y por carga: si la
 *    cuenta tiene idioma y no es el de la interfaz, la interfaz pasa al suyo;
 *    si no tiene, se le guarda el de la interfaz. La zona del dispositivo se
 *    guarda solo si es distinta, en la misma petición. Lo mandado ya no se
 *    vuelve a mandar en esta carga, falle o no (un 422 no se reintenta).
 * 2. Cambiar el idioma con sesión (el selector) lo guarda en la cuenta, tras
 *    1 s sin más cambios. Si falla, la interfaz se queda cambiada, sin aviso.
 *
 * Con la sesión sin confirmar (la copia del dispositivo, sin red) no se decide
 * nada: esa copia no trae ni el idioma ni la zona. Una API anterior a los
 * campos tampoco recibe nada.
 *
 * Usa la instancia de i18next, que es siempre la misma, y no el `i18n` de
 * `useTranslation`: en react-i18next 18 ese es otro objeto tras cada cambio de
 * idioma, y en las dependencias rehacía los efectos justo después del cambio;
 * la limpieza cancelaba la espera y el idioma elegido no se guardaba nunca.
 * Los efectos dependen solo de la cuenta (su id) y de si está lista: un objeto
 * `user` nuevo de la misma cuenta no cancela lo pendiente; cerrar sesión o
 * desmontar, sí.
 */
export const usePreferenciasDeLaCuenta = () => {
  const { user, sinConfirmar } = useAuth();
  const cuenta = user?.id ?? null;
  const delUsuario = preferenciasDelUsuario(user);
  const listo = Boolean(cuenta) && !sinConfirmar && delUsuario.conLosCampos;
  const idiomaDeLaCuenta = listo ? delUsuario.idioma : null;
  const zonaDeLaCuenta = listo ? delUsuario.zona : null;

  useEffect(() => {
    if (!listo || preferenciasConocidas()?.cuenta === cuenta) return;

    const idioma = decideElIdioma({
      idiomaDeLaCuenta,
      idiomaDeLaInterfaz: i18n.resolvedLanguage || i18n.language,
    });
    const zona = zonaQueGuardar({
      zonaDeLaCuenta,
      zonaDelDispositivo: zonaDelDispositivo(),
    });
    // `idioma` es lo que la cuenta tiene guardado (lo confirmado); `deseado`,
    // lo que se quiere que tenga. La zona se manda una sola vez por carga
    conocePreferencias({
      cuenta,
      idioma: normalizaIdioma(idiomaDeLaCuenta),
      deseado: idioma.guardaEnLaCuenta,
      zona: zona ?? zonaDeLaCuenta ?? null,
      zonaPorMandar: zona,
      enVuelo: false,
    });

    if (idioma.ponEnLaInterfaz) i18n.changeLanguage(idioma.ponEnLaInterfaz);
    sincroniza(cuenta);
  }, [listo, cuenta, idiomaDeLaCuenta, zonaDeLaCuenta]);

  useEffect(() => {
    if (!listo) return undefined;
    // Se guarda el idioma en que se queda tras 1 s sin cambios: ir y volver
    // con el selector no son varias peticiones (B3, revisión de seguridad)
    let espera = null;
    const alCambiarElIdioma = (lng) => {
      const idioma = normalizaIdioma(lng);
      if (!idioma) return;
      if (espera !== null) clearTimeout(espera);
      espera = setTimeout(() => {
        espera = null;
        if (preferenciasConocidas()?.cuenta !== cuenta) return;
        corrigePreferencias(cuenta, { deseado: idioma });
        sincroniza(cuenta);
      }, ESPERA_DEL_IDIOMA_MS);
    };
    i18n.on('languageChanged', alCambiarElIdioma);
    return () => {
      if (espera !== null) clearTimeout(espera);
      i18n.off('languageChanged', alCambiarElIdioma);
    };
  }, [listo, cuenta]);
};
