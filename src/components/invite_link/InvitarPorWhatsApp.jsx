import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, RefreshCw, Share2 } from 'lucide-react';
import { AL_PASAR } from '../ui/clasesDeComportamiento';
import customToast from '../../utils/toast';
import {
  compartirEnlace,
  copiarEnlace,
  direccionDeWhatsApp,
} from '../../utils/compartirEnlace';
import { useEnlaceDelCreador, claveDelFallo } from './useEnlaceDelCreador';
import { useConfirmacion } from './useConfirmacion';
import ConfirmacionDelEnlace from './ConfirmacionDelEnlace';
import AprobarCadaEntrada from './AprobarCadaEntrada';

const SECUNDARIO = `inline-flex min-h-11 items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-tinta border-[1.5px] border-tinta bg-fondo rounded-boton disabled:opacity-50 ${AL_PASAR}`;

/**
 * «Invitar por WhatsApp» (W1, ADR-066 del backend): solo para quien creó el
 * torneo o la partida. El enlace se pide al montar; el botón abre la hoja de
 * compartir en el móvil y WhatsApp Web en el ordenador (si la hoja falla, se
 * ofrece abrir WhatsApp con otro toque). Al lado, copiar el enlace y sacar
 * otro (el de antes deja de valer), con confirmación. En un torneo privado,
 * el interruptor de aprobar cada entrada.
 *
 * @param {Object} props
 * @param {string} props.targetKind - Un valor de `InviteTargetKind`
 * @param {string} props.targetId
 * @param {string} props.mensaje - El texto que acompaña al enlace
 * @param {string} props.pista - Qué pasa al entrar con él
 * @param {string} [props.pistaConAprobacion] - Lo mismo, si hay que aprobarlo
 * @param {boolean} [props.conAprobacion] - Ofrecer «Aprobar cada entrada»
 * @param {number} [props.pendientesPorEnlace] - Solicitudes por el enlace
 * @param {(n: number) => void} [props.alApagarLaAprobacion] - Cuántas entraron
 * @param {(abierta: boolean) => void} [props.alCambiarLaConfirmacion] - Para
 *   que quien la contiene no la desmonte con la confirmación abierta
 * @param {string} [props.margen] - El margen de la tarjeta en su pantalla
 * @param {string} [props.titulo] - Su título; por defecto, «Invitar por WhatsApp»
 */
const InvitarPorWhatsApp = ({
  targetKind,
  targetId,
  mensaje,
  pista,
  pistaConAprobacion = pista,
  conAprobacion = false,
  pendientesPorEnlace = 0,
  alApagarLaAprobacion,
  alCambiarLaConfirmacion,
  margen = 'mx-4 my-2',
  titulo: suTitulo,
}) => {
  const { t } = useTranslation('invitations');
  const titulo = useId();
  const creador = useEnlaceDelCreador({ targetKind, targetId });
  const { enlace, cargando, falloAlCargar, aviso } = creador;
  const confirmacion = useConfirmacion(alCambiarLaConfirmacion);
  // La hoja de compartir falló: WhatsApp, con un toque propio
  const [sinHoja, setSinHoja] = useState(false);

  const compartir = () => {
    setSinHoja(false);
    compartirEnlace({ texto: mensaje, url: enlace.url }).then((como) =>
      setSinHoja(como === 'fallo'),
    );
  };

  const abrirWhatsApp = () =>
    globalThis.open(
      direccionDeWhatsApp(mensaje, enlace.url),
      '_blank',
      'noopener,noreferrer',
    );

  const copiar = async () => {
    if (await copiarEnlace(enlace.url))
      customToast.success(t('organiser.copied'));
    else customToast.error(t('organiser.copyFailed'));
  };

  const confirmar = () =>
    confirmacion.ejecutar(creador.rotar, (error) => t(claveDelFallo(error)));

  return (
    <section
      aria-labelledby={titulo}
      data-testid="invitar-por-whatsapp"
      className={`${margen} rounded-tarjeta border border-contorno bg-tarjeta p-4`}
    >
      <h2 id={titulo} className="text-base font-semibold text-tinta">
        {suTitulo ?? t('organiser.title')}
      </h2>
      <p className="mt-1 text-sm text-tinta-suave">
        {conAprobacion && enlace?.requiresApproval ? pistaConAprobacion : pista}
      </p>

      {cargando && !enlace && (
        <p role="status" className="mt-3 text-sm text-tinta-suave">
          {t('organiser.loading')}
        </p>
      )}

      {falloAlCargar && !enlace && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-error">
            {t(falloAlCargar)}
          </p>
          <button type="button" onClick={creador.cargar} className={SECUNDARIO}>
            {t('organiser.retry')}
          </button>
        </div>
      )}

      {enlace && (
        <div className="mt-3 flex flex-col gap-3">
          <button
            type="button"
            onClick={compartir}
            data-testid="invitar-por-whatsapp-compartir"
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-sobre-contraste bg-contraste rounded-boton hover:opacity-90"
          >
            <Share2 aria-hidden="true" className="size-4" />
            {t('organiser.share')}
          </button>
          {sinHoja && (
            // Un botón y no un enlace: el token no queda en ningún atributo
            // que grabe Replay, y abrir en su propio toque no se bloquea
            <p role="status" className="sentry-block text-sm text-tinta">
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
          {/* `sentry-block`: Replay no graba el enlace (lleva el token) */}
          <p className="sentry-block min-w-0 text-xs text-tinta-suave">
            <span className="font-semibold">{t('organiser.linkLabel')}: </span>
            <span className="break-all select-all text-tinta">
              {enlace.url}
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={copiar} className={SECUNDARIO}>
              <Copy aria-hidden="true" className="size-4" />
              {t('organiser.copy')}
            </button>
            <button
              type="button"
              onClick={() => confirmacion.abrir('rotate')}
              className={SECUNDARIO}
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              {t('organiser.rotate')}
            </button>
          </div>
          {conAprobacion && (
            <AprobarCadaEntrada
              encendida={enlace.requiresApproval}
              pendientesPorEnlace={pendientesPorEnlace}
              cambiar={creador.cambiarLaAprobacion}
              alApagar={alApagarLaAprobacion}
            />
          )}
        </div>
      )}

      {confirmacion.abierta && (
        <ConfirmacionDelEnlace
          abierto
          titulo={t('organiser.confirm.rotateTitle')}
          cuerpo={t('organiser.confirm.rotateBody')}
          confirmar={t('organiser.confirm.rotate')}
          enviando={confirmacion.enviando}
          fallo={confirmacion.fallo}
          onConfirmar={confirmar}
          onCerrar={confirmacion.cerrar}
          testId="invitar-por-whatsapp-confirmar"
        />
      )}
    </section>
  );
};

export default InvitarPorWhatsApp;
