import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, Link2Off, RefreshCw, Share2 } from 'lucide-react';
import { AL_PASAR } from '../ui/clasesDeComportamiento';
import customToast from '../../utils/toast';
import { compartirEnlace, copiarEnlace } from '../../utils/compartirEnlace';
import { useEnlaceDelCreador, claveDelFallo } from './useEnlaceDelCreador';
import { useConfirmacion } from './useConfirmacion';
import ConfirmacionDelEnlace from './ConfirmacionDelEnlace';
import AprobarCadaEntrada from './AprobarCadaEntrada';

const SECUNDARIO = `inline-flex min-h-11 items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-tinta border-[1.5px] border-tinta bg-fondo rounded-boton disabled:opacity-50 ${AL_PASAR}`;

/**
 * «Invitar por WhatsApp» (W1, ADR-066 del backend): solo para quien creó el
 * torneo o la partida. El enlace se pide al montar; el botón abre la hoja de
 * compartir en el móvil y WhatsApp Web en el ordenador. Al lado, copiar el
 * enlace, sacar otro (el de antes deja de valer) y anularlo, los dos con
 * confirmación. En un torneo privado, el interruptor de aprobar cada entrada.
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
 * @param {string} [props.margen] - El margen de la tarjeta en su pantalla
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
  margen = 'mx-4 my-2',
}) => {
  const { t } = useTranslation('invitations');
  const titulo = useId();
  const creador = useEnlaceDelCreador({ targetKind, targetId });
  const { enlace, anulado, cargando, falloAlCargar } = creador;
  const confirmacion = useConfirmacion();
  // Sacar otro desde uno anulado, que no deja nada a medias: sin preguntar
  const [rotandoAnulado, setRotandoAnulado] = useState(false);

  const compartir = () => compartirEnlace({ texto: mensaje, url: enlace.url });

  const copiar = async () => {
    if (await copiarEnlace(enlace.url))
      customToast.success(t('organiser.copied'));
    else customToast.error(t('organiser.copyFailed'));
  };

  const confirmar = () => {
    const accion =
      confirmacion.datos === 'rotate' ? creador.rotar : creador.anular;
    confirmacion.ejecutar(accion, (error) => t(claveDelFallo(error)));
  };

  const sacarOtroDelAnulado = async () => {
    setRotandoAnulado(true);
    try {
      await creador.rotar();
    } catch (error) {
      customToast.error(t(claveDelFallo(error)));
    } finally {
      setRotandoAnulado(false);
    }
  };

  return (
    <section
      aria-labelledby={titulo}
      data-testid="invitar-por-whatsapp"
      className={`${margen} rounded-tarjeta border border-contorno bg-tarjeta p-4`}
    >
      <h2 id={titulo} className="text-base font-semibold text-tinta">
        {t('organiser.title')}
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

      {enlace && anulado && (
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-sm text-tinta">{t('organiser.revoked')}</p>
          <button
            type="button"
            onClick={sacarOtroDelAnulado}
            disabled={rotandoAnulado}
            className={`${SECUNDARIO} self-start`}
          >
            <RefreshCw aria-hidden="true" className="size-4" />
            {t('organiser.rotate')}
          </button>
        </div>
      )}

      {enlace && !anulado && (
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
          <p className="min-w-0 text-xs text-tinta-suave">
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
            <button
              type="button"
              onClick={() => confirmacion.abrir('revoke')}
              className={`${SECUNDARIO} border-error text-error`}
            >
              <Link2Off aria-hidden="true" className="size-4" />
              {t('organiser.revoke')}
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
          titulo={t(`organiser.confirm.${confirmacion.datos}Title`)}
          cuerpo={t(`organiser.confirm.${confirmacion.datos}Body`)}
          confirmar={t(`organiser.confirm.${confirmacion.datos}`)}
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
