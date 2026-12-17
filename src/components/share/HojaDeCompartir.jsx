import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, Share2, X } from 'lucide-react';
import ModalShell from '../ui/ModalShell';
import {
  BOTON_DE_WHATSAPP,
  BOTON_SECUNDARIO_DE_WHATSAPP,
} from '../ui/clasesDeComportamiento';
import { useTema } from '../../hooks/useTema';
import { useSinConexion } from '../../hooks/useSinConexion';
import customToast from '../../utils/toast';
import { ProblemaDelCompartido } from '../../domain/value_objects/Compartido';
import {
  PROBLEMA_DE_LA_IMAGEN,
  SIN_IMAGEN,
  useHojaDeCompartir,
} from './useHojaDeCompartir';

// Los problemas que se arreglan volviendo a probar
const CON_REINTENTO = new Set([
  ProblemaDelCompartido.UNKNOWN,
  ProblemaDelCompartido.OFFLINE,
  ProblemaDelCompartido.TOO_MANY_REQUESTS,
  PROBLEMA_DE_LA_IMAGEN,
]);

// Sin vista previa no es un error: «Enviar» manda solo el mensaje y el enlace
// (ADR-021). Un aviso neutro, en el texto suave del tema
const SIN_VISTA_PREVIA = new Set([PROBLEMA_DE_LA_IMAGEN, SIN_IMAGEN]);

/**
 * El texto de un problema. Una tarjeta que la API no deja compartir (su jugador no
 * comparte su actividad, o hay un bloqueo) da el mismo 404 que una que no existe:
 * se dice así, sin reintento (DECISIÓN).
 */
const claveDelProblema = (problema, que) =>
  problema === ProblemaDelCompartido.NOT_FOUND && que === 'SCORECARD'
    ? 'CARD_NOT_SHAREABLE'
    : problema;

const zonaDelNavegador = () => {
  try {
    return globalThis.Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    return '';
  }
};

/**
 * La hoja de compartir por WhatsApp (ADR-068, casos F; artboard
 * `movil-elegir-tema`). Sube desde abajo en el móvil; se sale siempre (Escape,
 * tocar fuera, la X). Enseña la imagen, el tema (por defecto el de la app) y
 * «Enviar por WhatsApp», que comparte el del tema elegido en el mismo toque;
 * «Copiar enlace», como otra salida. Si la hoja del sistema falla, enseña el enlace
 * para copiarlo con su propio toque. Sin red, «Enviar» se desactiva con su aviso.
 *
 * @param {Object} props
 * @param {{kind: string, scope: string, targetId?: string|null, subjectId?: string|null}} props.peticion
 * @param {'STANDINGS'|'SCORECARD'|'MATCH'|'STATS'} props.que - Qué se comparte (el título)
 * @param {Object} props.memoria - La del botón: lo creado se reutiliza al volver a abrir
 * @param {() => void} props.onClose
 */
const HojaDeCompartir = ({ peticion, que, memoria, onClose }) => {
  const { t, i18n } = useTranslation('invitations');
  const titulo = useId();
  const { tema: temaDeLaApp } = useTema();
  const sinConexion = useSinConexion();
  const hoja = useHojaDeCompartir({
    peticion,
    temaInicial: temaDeLaApp === 'oscuro' ? 'dark' : 'light',
    idioma: i18n.language ?? '',
    zona: zonaDelNavegador(),
    memoria,
  });
  const { problema } = hoja;
  // La hoja del sistema falló de verdad: se enseña el enlace (el de ese tema)
  const [fallo, setFallo] = useState(null);

  const envia = () =>
    hoja.envia().then((como) => {
      setFallo(como === 'fallo' ? hoja.url : null);
    });

  const copia = async () => {
    if (await hoja.copia()) customToast.success(t('share.sheet.copied'));
    else customToast.error(t('share.sheet.copyFailed'));
  };

  const temas = [
    ['light', t('share.sheet.light')],
    ['dark', t('share.sheet.dark')],
  ];

  return (
    <ModalShell
      isOpen
      onClose={onClose}
      labelledBy={titulo}
      hojaInferior
      testId="hoja-de-compartir"
      boxClassName="w-full bg-fondo text-tinta md:mx-4 md:max-w-md rounded-t-3xl md:rounded-tarjeta border border-contorno shadow-xl px-4 pt-3 pb-[calc(1.75rem+env(safe-area-inset-bottom))] max-h-[92dvh] overflow-y-auto"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={titulo} className="text-xl font-black">
          {t(`share.sheet.title.${que}`)}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('share.sheet.close')}
          className="inline-flex size-11 items-center justify-center rounded-full text-tinta-suave"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>

      <div className="mt-3 aspect-[1200/630] w-full overflow-hidden rounded-xl border border-tinta bg-tarjeta">
        {hoja.vista ? (
          <img
            src={hoja.vista}
            alt={t('share.sheet.previewAlt')}
            className="block size-full object-cover"
          />
        ) : (
          !problema && (
            <p
              role="status"
              className="flex size-full items-center justify-center p-4 text-center text-sm text-tinta-suave"
            >
              {t('share.sheet.preparing')}
            </p>
          )
        )}
      </div>

      <p className="mt-5 text-[0.8125rem] font-extrabold tracking-[0.1em] text-tinta-suave uppercase">
        {t('share.sheet.themeLabel')}
      </p>
      <div
        role="radiogroup"
        aria-label={t('share.sheet.themeLabel')}
        className="mt-2 grid grid-cols-2 gap-1 rounded-xl border-[1.5px] border-tinta p-1"
      >
        {temas.map(([cual, nombre]) => {
          const elegido = hoja.tema === cual;
          return (
            <button
              key={cual}
              type="button"
              role="radio"
              aria-checked={elegido}
              onClick={() => hoja.elige(cual)}
              className={`min-h-11 rounded-lg font-extrabold ${
                elegido ? 'bg-tinta text-fondo' : 'text-tinta'
              }`}
            >
              {nombre}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-sm text-tinta-suave">
        {t('share.sheet.themeHint')}
      </p>

      {(problema || sinConexion) && (
        <div className="mt-4">
          <p
            {...(SIN_VISTA_PREVIA.has(problema)
              ? { role: 'status', className: 'text-sm text-tinta-suave' }
              : {
                  role: 'alert',
                  className: 'text-sm font-semibold text-error',
                })}
          >
            {t(
              `share.sheet.problems.${claveDelProblema(problema ?? ProblemaDelCompartido.OFFLINE, que)}`,
            )}
          </p>
          {problema && CON_REINTENTO.has(problema) && (
            <button
              type="button"
              onClick={hoja.reintenta}
              className={`mt-2 ${BOTON_SECUNDARIO_DE_WHATSAPP}`}
            >
              {t('share.sheet.retry')}
            </button>
          )}
        </div>
      )}

      {fallo && fallo === hoja.url && (
        // El enlace a la vista, para copiarlo con su propio toque. `sentry-block`:
        // Replay no lo graba
        <div role="status" className="sentry-block mt-4 text-sm text-tinta">
          <p>{t('share.sheet.shareFailed')}</p>
          <p className="mt-1 break-all select-all font-semibold">{fallo}</p>
        </div>
      )}

      <div className="mt-5 grid gap-3">
        <button
          type="button"
          onClick={envia}
          disabled={!hoja.lista || sinConexion}
          className={`w-full ${BOTON_DE_WHATSAPP}`}
        >
          <Share2 aria-hidden="true" className="size-4" />
          {t('share.sheet.send')}
        </button>
        <button
          type="button"
          onClick={copia}
          disabled={!hoja.url}
          className={`w-full ${BOTON_SECUNDARIO_DE_WHATSAPP}`}
        >
          <Copy aria-hidden="true" className="size-4" />
          {t('share.sheet.copy')}
        </button>
      </div>
    </ModalShell>
  );
};

export default HojaDeCompartir;
