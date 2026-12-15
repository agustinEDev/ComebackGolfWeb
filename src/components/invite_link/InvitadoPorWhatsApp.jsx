import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw, Send } from 'lucide-react';
import { AL_PASAR } from '../ui/clasesDeComportamiento';
import {
  compartirEnlace,
  direccionDeWhatsApp,
  numeroDeWhatsApp,
} from '../../utils/compartirEnlace';
import { useEnlaceDelCreador, claveDelFallo } from './useEnlaceDelCreador';
import { useConfirmacion } from './useConfirmacion';
import ConfirmacionDelEnlace from './ConfirmacionDelEnlace';

const BOTON = `inline-flex min-h-11 items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-tinta border-[1.5px] border-tinta bg-fondo rounded-boton disabled:opacity-50 ${AL_PASAR}`;

/**
 * Alguien invitado por WhatsApp que aún no ha entrado (R1-R5, R11; ADR-067):
 * su nombre con «Por WhatsApp» y su enlace PERSONAL, que se pide al montar
 * para tenerlo cuando se pulse (la hoja de compartir sale del mismo toque).
 * «Enviar por WhatsApp» abre su chat si se sabe su teléfono con prefijo de
 * país; si no, la hoja de compartir (o WhatsApp Web). Después, «Volver a
 * enviar» (el mismo enlace) y, en una partida, «Sacar otro enlace».
 *
 * @param {Object} props
 * @param {string} props.targetKind - Un valor de `InviteTargetKind`
 * @param {string} props.targetId - La partida o el torneo
 * @param {string} props.personalFor - Su hueco o su invitación
 * @param {string} props.nombre
 * @param {string} props.mensaje - El texto que va delante del enlace
 * @param {string|null} [props.telefono] - El de la agenda, solo en memoria
 * @param {boolean} [props.conSacarOtro] - Ofrecer «Sacar otro enlace»
 * @param {(abierta: boolean) => void} [props.alCambiarLaConfirmacion]
 */
const InvitadoPorWhatsApp = ({
  targetKind,
  targetId,
  personalFor,
  nombre,
  mensaje,
  telefono = null,
  conSacarOtro = true,
  alCambiarLaConfirmacion,
}) => {
  const { t } = useTranslation('invitations');
  const creador = useEnlaceDelCreador({ targetKind, targetId, personalFor });
  const { enlace, cargando, falloAlCargar, aviso } = creador;
  const confirmacion = useConfirmacion(alCambiarLaConfirmacion);
  const [enviado, setEnviado] = useState(false);
  const [sinHoja, setSinHoja] = useState(false);

  const numero = numeroDeWhatsApp(telefono);

  const abrirWhatsApp = () =>
    globalThis.open(
      direccionDeWhatsApp(mensaje, enlace.url, numero),
      '_blank',
      'noopener,noreferrer',
    );

  const enviar = () => {
    setEnviado(true);
    setSinHoja(false);
    // Con su número, su chat; sin él, se elige en la hoja de compartir
    if (numero) {
      abrirWhatsApp();
      return;
    }
    compartirEnlace({ texto: mensaje, url: enlace.url }).then((como) =>
      setSinHoja(como === 'fallo'),
    );
  };

  const confirmar = () =>
    confirmacion.ejecutar(creador.rotar, (error) => t(claveDelFallo(error)));

  return (
    <li
      className="flex flex-col gap-2"
      data-testid={`invitado-por-whatsapp-${personalFor}`}
    >
      <span className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-tinta">
        <span className="min-w-0 font-medium break-words">{nombre}</span>
        <span className="shrink-0 rounded border border-current px-1.5 py-0.5 text-xs text-tinta-suave">
          {t('organiser.slots.byWhatsApp')}
        </span>
      </span>

      {cargando && !enlace && (
        <p role="status" className="text-sm text-tinta-suave">
          {t('organiser.loading')}
        </p>
      )}
      {falloAlCargar && !enlace && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-error">
            {t(falloAlCargar)}
          </p>
          <button type="button" onClick={creador.cargar} className={BOTON}>
            {t('organiser.retry')}
          </button>
        </div>
      )}

      {enlace && (
        <span className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={enviar}
            aria-label={t(
              enviado
                ? 'organiser.slots.resendAria'
                : 'organiser.slots.sendAria',
              { name: nombre },
            )}
            className="inline-flex min-h-11 items-center justify-center gap-2 px-3 py-2 text-sm font-semibold text-sobre-contraste bg-contraste rounded-boton hover:opacity-90"
          >
            <Send aria-hidden="true" className="size-4" />
            {t(enviado ? 'organiser.slots.resend' : 'organiser.slots.send')}
          </button>
          {conSacarOtro && (
            <button
              type="button"
              onClick={() => confirmacion.abrir('rotate')}
              aria-label={t('organiser.slots.rotateAria', { name: nombre })}
              className={BOTON}
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              {t('organiser.rotate')}
            </button>
          )}
        </span>
      )}
      {sinHoja && (
        <p role="status" className="text-sm text-tinta">
          {t('organiser.shareFailed')}{' '}
          <button
            type="button"
            onClick={abrirWhatsApp}
            className="min-h-11 font-semibold underline"
          >
            {t('organiser.openWhatsApp')}
          </button>
        </p>
      )}
      {aviso && (
        <p role="status" className="text-sm text-tinta">
          {t(aviso)}
        </p>
      )}

      {confirmacion.abierta && (
        <ConfirmacionDelEnlace
          abierto
          titulo={t('organiser.slots.rotateTitle', { name: nombre })}
          cuerpo={t('organiser.slots.rotateBody', { name: nombre })}
          confirmar={t('organiser.confirm.rotate')}
          enviando={confirmacion.enviando}
          fallo={confirmacion.fallo}
          onConfirmar={confirmar}
          onCerrar={confirmacion.cerrar}
          testId="invitado-por-whatsapp-confirmar"
        />
      )}
    </li>
  );
};

export default InvitadoPorWhatsApp;
