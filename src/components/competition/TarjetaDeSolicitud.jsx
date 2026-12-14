import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Clock } from 'lucide-react';
import ModalShell from '../ui/ModalShell';
import { AL_PASAR } from '../ui/clasesDeComportamiento';
import EtiquetaDelTipo from './EtiquetaDelTipo';
import customToast from '../../utils/toast';
import { esFalloDeRed } from '../../utils/sinCobertura';
import { esNoEncontrada } from '../../utils/noEncontrada';
import { formatDateRange } from '../../services/competitions';
import { useConfirmacion } from '../invite_link/useConfirmacion';
import { cancelEnrollmentRequestUseCase } from '../../composition/solicitudesDeInscripcion';

// Ya no estaba pendiente (aprobada, rechazada o retirada en otro sitio). La
// API no da un `error_code` para ese caso (`EnrollmentStateError`, 400 con su
// texto): se mira el estado. El 404 (ya no existe) se mira aparte
const YA_NO_PENDIENTE = new Set([400, 409]);

/**
 * La tarjeta reducida de «Mis competiciones» (API, 12 dic 2026): un torneo
 * privado en el que solo se tiene una solicitud. Su ficha da 404 hasta que la
 * aprueben, así que no se abre: dice «Solicitud enviada» con lo básico y deja
 * retirarla, con una confirmación de la que siempre se sale. Retirada, sale de
 * la lista; si ya no estaba pendiente, la lista se relee y decide.
 *
 * @param {Object} props
 * @param {Object} props.competition - La tarjeta reducida (`limited: true`)
 * @param {(id: string) => void} props.alRetirarse - Retirada: ya no hay solicitud
 * @param {() => void} props.alCambiar - Ya no estaba pendiente: releer la lista
 */
const TarjetaDeSolicitud = ({ competition, alRetirarse, alCambiar }) => {
  const { t, i18n } = useTranslation('competitions');
  const titulo = useId();
  const idTitulo = useId();
  const idCuerpo = useId();
  const confirmacion = useConfirmacion();

  const retirar = () => {
    let retirada = false;
    return confirmacion
      .ejecutar(
        async () => {
          try {
            await cancelEnrollmentRequestUseCase.execute(
              competition.myEnrollmentId,
            );
            customToast.success(t('myCompetitions.request.withdrawn'));
            retirada = true;
          } catch (error) {
            // Ya no estaba pendiente, o ya no existe (un 404 de la API)
            if (!YA_NO_PENDIENTE.has(error?.status) && !esNoEncontrada(error))
              throw error;
            customToast.info(t('myCompetitions.request.notPending'));
          }
        },
        (error) =>
          t(
            esFalloDeRed(error)
              ? 'myCompetitions.request.offline'
              : 'myCompetitions.request.failed',
          ),
      )
      .then((bien) => {
        if (!bien) return;
        // Retirada, sale ya; si ya no estaba pendiente (quizá la aprobaron a
        // la vez), lo decide la lista releída: no se oculta a mano
        if (retirada) alRetirarse(competition.id);
        else alCambiar();
      });
  };

  const fechas =
    competition.startDate && competition.endDate
      ? formatDateRange(
          competition.startDate,
          competition.endDate,
          i18n.language,
        )
      : null;

  return (
    <article
      aria-labelledby={titulo}
      data-testid="tarjeta-solicitud"
      className="min-w-0 rounded-tarjeta border border-contorno bg-tarjeta p-4"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <EtiquetaDelTipo tipo={competition.tournamentType} />
        <span className="inline-flex items-center gap-1 rounded-full border border-linea px-2 py-0.5 text-[11px] font-semibold text-tinta">
          <Clock aria-hidden="true" className="size-3" />
          {t('myCompetitions.request.badge')}
        </span>
      </div>
      <h3 id={titulo} className="mt-2 break-words text-lg font-bold text-tinta">
        {competition.name}
      </h3>
      {competition.organizerName && (
        <p className="text-sm text-tinta-suave">
          {t('myCompetitions.request.organizer', {
            name: competition.organizerName,
          })}
        </p>
      )}
      {fechas && <p className="text-sm text-tinta-suave">{fechas}</p>}
      <p className="mt-2 text-sm text-tinta">
        {t('myCompetitions.request.hint')}
      </p>
      {competition.myEnrollmentId && (
        <button
          type="button"
          onClick={() => confirmacion.abrir(competition.id)}
          aria-label={t('myCompetitions.request.withdrawAria', {
            name: competition.name,
          })}
          className={`mt-3 min-h-11 px-4 py-2 text-sm font-medium text-error border-[1.5px] border-error bg-fondo rounded-boton ${AL_PASAR}`}
        >
          {t('myCompetitions.request.withdraw')}
        </button>
      )}

      {confirmacion.abierta && (
        <ModalShell
          isOpen
          onClose={confirmacion.cerrar}
          labelledBy={idTitulo}
          describedBy={idCuerpo}
          busy={confirmacion.enviando}
          maxWidthClass="max-w-sm"
          testId="retirar-solicitud-confirmar"
        >
          <h2 id={idTitulo} className="mb-1 text-lg font-semibold text-tinta">
            {t('myCompetitions.request.confirmTitle')}
          </h2>
          <p id={idCuerpo} className="mb-4 text-sm text-tinta-suave">
            {t('myCompetitions.request.confirmBody')}
          </p>
          {confirmacion.fallo && (
            <p role="alert" className="mb-4 text-sm text-error">
              {confirmacion.fallo}
            </p>
          )}
          {confirmacion.enviando && (
            <p className="mb-4 text-xs text-tinta-suave">
              {t('myCompetitions.request.stillGoes')}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={confirmacion.cerrar}
              className={`min-h-11 px-4 py-2 text-sm font-medium text-tinta border border-borde rounded-md ${AL_PASAR}`}
            >
              {t(
                confirmacion.enviando
                  ? 'myCompetitions.request.close'
                  : 'myCompetitions.request.cancel',
              )}
            </button>
            <button
              type="button"
              onClick={retirar}
              disabled={confirmacion.enviando}
              className="min-h-11 px-4 py-2 text-sm font-medium text-sobre-contraste bg-error rounded-boton hover:opacity-90 disabled:opacity-50"
            >
              {t('myCompetitions.request.confirm')}
            </button>
          </div>
        </ModalShell>
      )}
    </article>
  );
};

export default TarjetaDeSolicitud;
