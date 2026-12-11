import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import CampoDeHandicap from '../ui/CampoDeHandicap';
import { Gender } from '../../domain/value_objects/Gender';
import { InviteLinkProblem } from '../../domain/value_objects/InviteLink';
import { AL_PULSAR_BOTON, PRINCIPAL } from '../ui/clasesDeBoton';

/**
 * Si el fallo es del dato (la API lo rechaza con 400/422, o el caso de uso lo
 * rechaza antes de mandarlo) y no de la red, del CSRF o del servidor.
 */
const esElDato = (error) =>
  error?.status === 400 ||
  error?.status === 422 ||
  (error?.status === undefined && !error?.sinConexion);

const CAMPO =
  'w-full rounded-lg border border-borde bg-fondo px-3 py-3 text-base text-tinta focus:outline-none focus-visible:border-tinta';

/**
 * Lo que le falta al perfil para entrar (W8: 400 GENDER_REQUIRED o
 * HANDICAP_REQUIRED), pedido en la misma página. `onGuardar` recibe el valor y
 * guarda; si lanza, se dice aquí y no se vuelve a entrar.
 *
 * @param {{falta: string, enviando: boolean, onGuardar: (valor: string) => Promise<void>}} props
 */
const DatoQueFalta = ({ falta, enviando, onGuardar }) => {
  const { t } = useTranslation('invitations');
  const [valor, setValor] = useState('');
  // `invalid`: el dato no vale; `notSaved`: no se pudo guardar (red, 403, 500)
  const [error, setError] = useState(null);
  // Mientras se guarda (y se vuelve a entrar), un segundo toque no hace nada: la ref
  // para dos toques en el mismo pintado, el estado para apagar el botón
  const [guardando, setGuardando] = useState(false);
  const enCurso = useRef(false);
  const campo = useId();
  const delError = useId();
  const esGenero = falta === InviteLinkProblem.GENDER_REQUIRED;

  const guarda = async (e) => {
    e.preventDefault();
    if (!valor || enviando || enCurso.current) return;
    enCurso.current = true;
    setGuardando(true);
    setError(null);
    try {
      await onGuardar(valor);
    } catch (e) {
      setError(esElDato(e) ? 'invalid' : 'notSaved');
    } finally {
      enCurso.current = false;
      setGuardando(false);
    }
  };

  return (
    <form
      onSubmit={guarda}
      className="rounded-tarjeta border border-contorno bg-tarjeta p-5"
    >
      <h2 className="text-lg font-semibold text-tinta">
        {t(
          esGenero
            ? 'inviteLink.missing.genderTitle'
            : 'inviteLink.missing.handicapTitle',
        )}
      </h2>
      <p className="mt-1 text-sm text-tinta-suave">
        {t(
          esGenero
            ? 'inviteLink.missing.genderHint'
            : 'inviteLink.missing.handicapHint',
        )}
      </p>
      <label
        htmlFor={campo}
        className="mt-4 block text-sm font-semibold text-tinta"
      >
        {t(
          esGenero
            ? 'inviteLink.missing.genderLabel'
            : 'inviteLink.missing.handicapLabel',
        )}
      </label>
      <div className="mt-2">
        {esGenero ? (
          <select
            id={campo}
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            aria-describedby={error ? delError : undefined}
            className={CAMPO}
          >
            <option value="">
              {t('inviteLink.missing.genderPlaceholder')}
            </option>
            <option value={Gender.MALE}>
              {t('inviteLink.missing.genderOptions.MALE')}
            </option>
            <option value={Gender.FEMALE}>
              {t('inviteLink.missing.genderOptions.FEMALE')}
            </option>
          </select>
        ) : (
          <CampoDeHandicap
            id={campo}
            value={valor}
            onChange={setValor}
            aria-describedby={error ? delError : undefined}
            className={CAMPO}
          />
        )}
      </div>
      {error && (
        <p id={delError} role="alert" className="mt-2 text-sm text-error">
          {t(`inviteLink.missing.${error}`)}
        </p>
      )}
      <button
        type="submit"
        disabled={!valor || enviando || guardando}
        className={`mt-4 w-full px-5 py-3 ${PRINCIPAL} ${AL_PULSAR_BOTON}`}
      >
        {t('inviteLink.missing.save')}
      </button>
    </form>
  );
};

export default DatoQueFalta;
