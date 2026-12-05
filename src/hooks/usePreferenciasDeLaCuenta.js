import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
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
} from '../services/preferenciasConocidas';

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
 * El idioma y la zona de la cuenta (API ADR-064, web ADR-018), con la sesión
 * ya confirmada por el servidor. Lo monta uno solo, en `App.jsx`, mientras
 * hay sesión:
 *
 * 1. Al entrar o al recuperar la sesión, una vez por cuenta y por carga: si la
 *    cuenta tiene idioma y no es el de la interfaz, la interfaz pasa al suyo;
 *    si no tiene, se le guarda el de la interfaz. La zona del dispositivo se
 *    guarda solo si es distinta, en la misma petición. Lo mandado ya no se
 *    vuelve a mandar en esta carga, falle o no (un 422 no se reintenta).
 * 2. Cambiar el idioma con sesión (el selector) lo guarda en la cuenta. Si
 *    falla, la interfaz se queda cambiada, sin aviso.
 *
 * Con la sesión sin confirmar (la copia del dispositivo, sin red) no se decide
 * nada: esa copia no trae ni el idioma ni la zona. Una API anterior a los
 * campos tampoco recibe nada.
 */
export const usePreferenciasDeLaCuenta = () => {
  const { user, sinConfirmar } = useAuth();
  const { i18n } = useTranslation();
  const cuenta = user?.id ?? null;
  const conLosCampos = Boolean(user) && 'language' in user;
  const listo = Boolean(cuenta) && !sinConfirmar && conLosCampos;
  const idiomaDeLaCuenta = listo ? user.language : null;
  const zonaDeLaCuenta = listo ? user.time_zone : null;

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
    // Lo que la cuenta tendrá: se apunta antes de mandarlo, así el cambio de
    // idioma de la regla no se guarda de vuelta y nada se manda dos veces
    conocePreferencias({
      cuenta,
      idioma:
        idioma.guardaEnLaCuenta ??
        idioma.ponEnLaInterfaz ??
        normalizaIdioma(idiomaDeLaCuenta),
      zona: zona ?? zonaDeLaCuenta ?? null,
    });

    if (idioma.ponEnLaInterfaz) i18n.changeLanguage(idioma.ponEnLaInterfaz);
    if (idioma.guardaEnLaCuenta || zona) {
      guarda({
        ...(idioma.guardaEnLaCuenta
          ? { language: idioma.guardaEnLaCuenta }
          : {}),
        ...(zona ? { timeZone: zona } : {}),
      }).catch(() => {});
    }
  }, [listo, cuenta, idiomaDeLaCuenta, zonaDeLaCuenta, i18n]);

  useEffect(() => {
    if (!listo) return undefined;
    const alCambiarElIdioma = (lng) => {
      const idioma = normalizaIdioma(lng);
      const conocidas = preferenciasConocidas();
      if (!idioma || conocidas?.cuenta !== cuenta) return;
      const antes = conocidas.idioma;
      if (idioma === antes) return;
      corrigePreferencias(cuenta, { idioma });
      guarda({ language: idioma }).catch(() => {
        // No quedó guardado: el siguiente cambio a este idioma lo vuelve a probar
        if (preferenciasConocidas()?.idioma === idioma)
          corrigePreferencias(cuenta, { idioma: antes });
      });
    };
    i18n.on('languageChanged', alCambiarElIdioma);
    return () => i18n.off('languageChanged', alCambiarElIdioma);
  }, [listo, cuenta, i18n]);
};
