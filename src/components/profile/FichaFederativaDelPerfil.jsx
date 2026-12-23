import { useTranslation } from 'react-i18next';
import { AL_PASAR } from '../ui/clasesDeComportamiento';

/**
 * La ficha de la RFEG en el perfil (23 dic 2026). Con ficha confirmada, su
 * licencia y «No soy yo», también para quien ya no está en España (la licencia
 * se conserva al cambiar de país). Sin ficha, y solo en España, «Buscar mi ficha».
 *
 * @param {Object} props
 * @param {string|null} props.licencia - La confirmada, o null
 * @param {boolean} props.puedeBuscar - Si es de España: solo entonces hay dónde buscar
 * @param {() => void} props.onBuscar
 * @param {() => void} props.onNoSoyYo
 * @param {boolean} [props.quitando=false]
 */
const FichaFederativaDelPerfil = ({
  licencia,
  puedeBuscar,
  onBuscar,
  onNoSoyYo,
  quitando = false,
}) => {
  const { t } = useTranslation('profile');
  if (!licencia && !puedeBuscar) return null;
  return (
    <div
      className="mt-4 pt-4 border-t border-linea"
      data-testid="ficha-federativa-del-perfil"
    >
      <p className="text-sm font-semibold text-tinta mb-2">
        {t('rfegRecord.title')}
      </p>
      {licencia ? (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-tinta break-words">
              {t('rfegRecord.licence', { licence: licencia })}
            </p>
            <p className="text-xs text-tinta-suave mt-1">
              {t('rfegRecord.confirmed')}
            </p>
          </div>
          <button
            type="button"
            onClick={onNoSoyYo}
            disabled={quitando}
            className={`min-h-11 shrink-0 rounded-boton border-[1.5px] border-tinta bg-fondo px-4 py-2 text-sm font-bold text-tinta disabled:opacity-50 disabled:cursor-not-allowed ${AL_PASAR}`}
          >
            {quitando ? t('rfegRecord.removing') : t('rfegRecord.notMe')}
          </button>
        </div>
      ) : (
        <>
          <p className="text-xs text-tinta-suave mb-3">
            {t('rfegRecord.findHelp')}
          </p>
          <button
            type="button"
            onClick={onBuscar}
            className={`w-full min-h-11 rounded-boton border-[1.5px] border-tinta bg-fondo px-4 py-2 font-bold text-tinta ${AL_PASAR}`}
          >
            {t('rfegRecord.find')}
          </button>
        </>
      )}
    </div>
  );
};

export default FichaFederativaDelPerfil;
