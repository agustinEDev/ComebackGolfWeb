import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import customToast from '../../utils/toast';
import { formatoDeIndice } from '../../utils/formatoDeHandicap';
import { registraElFallo } from '../../utils/registraElFallo';
import { corrigeLaFichaEnLaSesion } from '../../services/sesionCompartida';
import {
  listRfegCandidatesUseCase,
  confirmRfegRecordUseCase,
} from '../../composition';

// Qué se enseña cuando la lista no llega: el límite por hora y la RFEG caída
// tienen su texto; lo demás, uno general. Los tres con «Reintentar» menos el límite
const faseDelFallo = (error) => {
  if (error?.status === 429) return 'limite';
  if (error?.status === 503) return 'caida';
  return 'fallo';
};

const TEXTO_DEL_FALLO = {
  limite: 'rfegRecord.rateLimited',
  caida: 'rfegRecord.unavailable',
  fallo: 'rfegRecord.loadFailed',
};

/**
 * «¿Eres tú?» (23 dic 2026): las fichas de la RFEG compatibles con el nombre de
 * la cuenta, para que el jugador diga cuál es la suya. Ninguna se asigna sola,
 * y cuáles son compatibles lo decide el servidor.
 *
 * Se pide al montar: cada apertura es una consulta a la RFEG (10 por hora).
 *
 * @param {Object} props
 * @param {() => void} props.onConfirmada - Ya hay ficha: quien la enseña relee el usuario
 * @param {(() => void)|null} [props.alRevisarElNombre] - Sin fichas, a dónde ir a
 *   corregir el nombre. Sin él no se ofrece (ya se está en esa pantalla)
 * @param {boolean} [props.bloqueada] - Quien la enseña está mandando otra cosa
 *   sobre la ficha («No estoy federado»): mientras, no se confirma ninguna
 * @param {((confirmando: boolean) => void)|null} [props.alCambiarElEnvio] - Para
 *   que quien la enseña sepa que se está confirmando una y no mande lo suyo
 */
const FichasFederativas = ({
  onConfirmada,
  alRevisarElNombre = null,
  bloqueada = false,
  alCambiarElEnvio = null,
}) => {
  const { t, i18n } = useTranslation('profile');
  const [estado, setEstado] = useState({ fase: 'cargando', fichas: [] });
  const [intento, setIntento] = useState(0);
  // La licencia que se está confirmando: mientras, no se confirma otra
  const [confirmando, setConfirmando] = useState(null);
  const hayEnvio = confirmando !== null;
  useEffect(() => {
    alCambiarElEnvio?.(hayEnvio);
  }, [hayEnvio, alCambiarElEnvio]);
  const montada = useRef(true);
  useEffect(() => {
    montada.current = true;
    return () => {
      montada.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelado = false;
    listRfegCandidatesUseCase
      .execute()
      .then((fichas) => {
        if (cancelado) return;
        setEstado({ fase: fichas.length > 0 ? 'lista' : 'vacia', fichas });
      })
      .catch((error) => {
        if (cancelado) return;
        const fase = faseDelFallo(error);
        // El límite y la RFEG caída son respuestas esperadas; lo demás, no
        if (fase === 'fallo')
          registraElFallo(
            'FichasFederativas.loading-the-rfeg-candidates',
            'Error loading the RFEG candidates:',
            error,
          );
        setEstado({ fase, fichas: [] });
      });
    return () => {
      cancelado = true;
    };
  }, [intento]);

  const reintenta = () => {
    setEstado({ fase: 'cargando', fichas: [] });
    setIntento((n) => n + 1);
  };

  const confirma = async (ficha) => {
    if (confirmando) return;
    setConfirmando(ficha.licence);
    try {
      const usuario = await confirmRfegRecordUseCase.execute({
        licence: ficha.licence,
      });
      // Ya, sin esperar a la relectura de quien la enseña, que puede fallar
      corrigeLaFichaEnLaSesion(usuario);
      customToast.success(t('rfegRecord.confirmedToast'));
      onConfirmada();
    } catch (error) {
      if (error?.status === 400) {
        // Ya no es de las compatibles (cambió el nombre entretanto): otra vez
        customToast.error(t('rfegRecord.noLongerValid'));
        if (montada.current) reintenta();
      } else if (error?.status === 429) {
        customToast.error(t('rfegRecord.rateLimited'));
      } else if (error?.status === 503) {
        customToast.error(t('rfegRecord.unavailable'));
      } else {
        registraElFallo(
          'FichasFederativas.confirming-the-rfeg-record',
          'Error confirming the RFEG record:',
          error,
        );
        customToast.error(t('rfegRecord.confirmFailed'));
      }
    } finally {
      if (montada.current) setConfirmando(null);
    }
  };

  if (estado.fase === 'cargando') {
    return (
      <p role="status" className="text-sm text-tinta-suave">
        {t('rfegRecord.loading')}
      </p>
    );
  }

  if (estado.fase === 'vacia') {
    return (
      <div className="space-y-3" data-testid="fichas-vacia">
        <p className="text-sm font-semibold text-tinta">
          {t('rfegRecord.empty')}
        </p>
        <p className="text-sm text-tinta-suave">{t('rfegRecord.emptyHelp')}</p>
        {alRevisarElNombre && (
          <button
            type="button"
            onClick={alRevisarElNombre}
            className="w-full min-h-11 rounded-boton border-[1.5px] border-tinta bg-fondo px-4 py-2 text-sm font-bold text-tinta"
          >
            {t('rfegRecord.reviewName')}
          </button>
        )}
      </div>
    );
  }

  if (estado.fase !== 'lista') {
    return (
      <div className="space-y-3" data-testid={`fichas-${estado.fase}`}>
        <p role="alert" className="text-sm text-tinta">
          {t(TEXTO_DEL_FALLO[estado.fase])}
        </p>
        {estado.fase !== 'limite' && (
          <button
            type="button"
            onClick={reintenta}
            className="w-full min-h-11 rounded-boton border-[1.5px] border-tinta bg-fondo px-4 py-2 text-sm font-bold text-tinta"
          >
            {t('rfegRecord.retry')}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-tinta-suave">{t('rfegRecord.intro')}</p>
      <ul className="space-y-2">
        {estado.fichas.map((ficha, i) => (
          <li
            key={ficha.licence}
            // Con el puesto y no con la licencia: los atributos llegan a la
            // grabación de errores, que solo tapa el texto (revisión de seguridad)
            data-testid={`ficha-${i}`}
            className="flex items-center justify-between gap-3 rounded-xl border border-linea bg-fondo p-3"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-tinta break-words">
                {ficha.fullName}
              </p>
              <p className="text-xs text-tinta-suave">
                {[
                  t('rfegRecord.licence', { licence: ficha.licence }),
                  ficha.handicap === null
                    ? t('rfegRecord.noHandicap')
                    : t('rfegRecord.handicap', {
                        handicap: formatoDeIndice(
                          ficha.handicap,
                          i18n.language,
                        ),
                      }),
                ].join(' · ')}
              </p>
              {(ficha.club || ficha.federation) && (
                <p className="text-xs text-tinta-suave break-words">
                  {[ficha.club, ficha.federation].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => confirma(ficha)}
              disabled={hayEnvio || bloqueada}
              className="min-h-11 shrink-0 rounded-boton bg-contraste px-4 py-2 text-sm font-bold text-sobre-contraste disabled:opacity-50"
            >
              {confirmando === ficha.licence
                ? t('rfegRecord.confirming')
                : t('rfegRecord.itsMe')}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default FichasFederativas;
