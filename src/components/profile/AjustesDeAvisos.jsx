import { Bell } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BOLA_ENCENDIDA, CARRIL_ENCENDIDO } from '../ui/clasesDeComportamiento';
import { SettingsGroup, SettingsControlRow } from './SettingsList';
import { useAvisosDelMovil } from '../../hooks/useAvisosDelMovil';
import customToast from '../../utils/toast';

/**
 * Los avisos de este móvil, en Perfil → Ajustes (web ADR-018). Solo dentro de
 * la app con el plugin: fuera no se pinta ni el grupo.
 *
 * Encendido es lo que es verdad: el permiso concedido Y el token de esta
 * cuenta guardado bien en este móvil en esta carga. Una cuenta que nunca los
 * activó aquí lo ve apagado aunque el sistema tenga el permiso (otra cuenta lo
 * concedió): encenderlo es un toque. Apagarlo quita el token en la API y se
 * recuerda para esta cuenta en este móvil. Con el permiso denegado en el sistema, el
 * interruptor sale apagado, lo dice, y tocarlo abre los ajustes del móvil: la
 * web no puede volver a preguntar.
 */
const AjustesDeAvisos = () => {
  const { t } = useTranslation('profile');
  const {
    disponible,
    permiso,
    activados,
    ocupado,
    activa,
    desactiva,
    abreAjustes,
  } = useAvisosDelMovil();
  if (!disponible || permiso === null) return null;
  // Lo que dice el sistema, que el hook relee al volver a la app: si se permite
  // en Ajustes y se vuelve, el interruptor ya activa (revisión, 5 dic 2026)
  const denegado = permiso === 'denegado';

  const alTocar = async () => {
    if (ocupado) return;
    if (activados) {
      if (!(await desactiva())) customToast.error(t('avisos.falloAlApagar'));
      return;
    }
    if (denegado) {
      abreAjustes();
      return;
    }
    // Denegado: `activa` deja el permiso en «denegado» y desde ahí se dice
    if ((await activa()) === 'fallo') customToast.error(t('avisos.fallo'));
  };

  return (
    <SettingsGroup title={t('sections.notifications')}>
      <SettingsControlRow
        icon={Bell}
        label={t('avisos.label')}
        description={
          denegado && !activados ? t('avisos.denegados') : t('avisos.hint')
        }
      >
        <button
          type="button"
          role="switch"
          aria-checked={activados}
          aria-label={t('avisos.label')}
          disabled={ocupado}
          onClick={alTocar}
          data-testid="interruptor-de-avisos"
          className={`relative w-11 h-6 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
            activados ? CARRIL_ENCENDIDO : 'bg-borde'
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full transition-transform ${
              activados ? `translate-x-5 ${BOLA_ENCENDIDA}` : 'bg-fondo'
            }`}
          />
        </button>
      </SettingsControlRow>
    </SettingsGroup>
  );
};

export default AjustesDeAvisos;
