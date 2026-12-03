import { AL_PASAR } from '../ui/clasesDeComportamiento';
import { useId, useRef, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import ModalShell from '../ui/ModalShell';
import { registraElFallo } from '../../utils/registraElFallo';

// La explicación de la ventana, por proveedor y acción
const EXPLICACION = {
  google: {
    vincular: 'edit.linkedAccounts.passwordExplanation',
    desvincular: 'edit.linkedAccounts.unlinkPasswordExplanation',
  },
  apple: {
    vincular: 'edit.linkedAccounts.passwordExplanationApple',
    desvincular: 'edit.linkedAccounts.unlinkPasswordExplanationApple',
  },
};
// Y la de confirmar con el código del correo (cuenta sin contraseña, ADR-061)
const EXPLICACION_CON_CODIGO = {
  google: {
    vincular: 'edit.linkedAccounts.codeExplanation',
    desvincular: 'edit.linkedAccounts.unlinkCodeExplanation',
  },
  apple: {
    vincular: 'edit.linkedAccounts.codeExplanationApple',
    desvincular: 'edit.linkedAccounts.unlinkCodeExplanationApple',
  },
};

/** Lo que se espera antes de poder pedir otro código (la API: 3 por hora). */
const ESPERA_PARA_REENVIAR_S = 60;
/** Los números del código del correo. */
const LARGO_DEL_CODIGO = 6;

const ahoraMs = () => Date.now();
/** Los segundos que faltan hasta una hora límite (nunca negativos). */
const segundosHasta = (hasta) =>
  Math.max(0, Math.ceil((hasta - ahoraMs()) / 1000));
/** Hasta cuándo se espera para reenviar un código pedido hace `haceMs`. */
const reenvioHastaTras = (haceMs) =>
  ahoraMs() - haceMs + ESPERA_PARA_REENVIAR_S * 1000;

/**
 * Confirma que es el dueño antes de vincular o desvincular Google o Apple (BE #753,
 * tabla D del 8 nov 2026, ADR-016, ADR-061). Con solo la sesión, una robada podía
 * añadir un proveedor que sobrevive a restablecer la contraseña, o quitar el del
 * dueño. El nombre con «Google» se queda por no mover lo que ya lo usaba.
 *
 * Con contraseña, pide la actual. Sin ella, el código de 6 números que se le manda
 * al correo: primero «Enviar código», luego el código, con «Reenviar» tras una
 * espera. Si la marca de un código ya aceptado sigue viva, deja continuar sin otro.
 *
 * De un modal se sale siempre: «Cancelar» y Escape cierran también mientras comprueba;
 * lo escrito no se pierde por un toque en el fondo.
 *
 * @param {Object} props
 * @param {boolean} props.isOpen
 * @param {Function} props.onClose
 * @param {(secreto: string) => Promise<string|null|{clave: string, codigoGastado: true}>} props.alConfirmar
 *   Recibe la contraseña, el código o, ya confirmado (`yaConfirmado`), un texto
 *   vacío. Devuelve la clave del error que enseñar en la ventana, o null si no hay
 *   nada que enseñar en ella (fue bien, o el fallo ya lo avisó quien llama con un
 *   toast: D9). Con el código, si la llamada a la API de vincular o desvincular
 *   falló y gastó la marca, `{clave, codigoGastado}`: hay que pedir otro
 * @param {'vincular'|'desvincular'} [props.para] Para vincular, si va bien la página se va
 *   a Google y la ventana se queda; para desvincular, la página se queda y la ventana se
 *   cierra (también tras un fallo general avisado con un toast)
 * @param {'google'|'apple'} [props.proveedor] De quién es la cuenta (ADR-016): solo cambia
 *   la explicación. Vincular Apple desde la hoja nativa de iOS no se va de la página: la
 *   cierra quien llama
 * @param {boolean} [props.conCodigo] Sin contraseña: confirma con el código del correo
 *   (ADR-061); `alConfirmar` recibe entonces el código
 * @param {string} [props.correo] A dónde va el código (el correo de la cuenta)
 * @param {() => Promise<string|null>} [props.alPedirElCodigo] Pide el código; devuelve
 *   la clave del error que enseñar, o null si se mandó
 * @param {number|null} [props.codigoPedidoHaceMs] Si ya se pidió un código que sigue
 *   valiendo, hace cuánto: la ventana se abre en su campo, con lo que quede de espera
 * @param {boolean} [props.yaConfirmado] Con el código, si la marca de un código ya
 *   aceptado sigue viva (lo de después falló antes de llegar a la API): se continúa
 *   sin pedir otro, y `alConfirmar` recibe un texto vacío
 */
const ContrasenaParaGoogleModal = ({
  isOpen,
  onClose,
  alConfirmar,
  para = 'vincular',
  proveedor = 'google',
  conCodigo = false,
  correo,
  alPedirElCodigo,
  codigoPedidoHaceMs = null,
  yaConfirmado = false,
}) => {
  const desvincular = para === 'desvincular';
  const { t } = useTranslation('profile');
  const [password, setPassword] = useState('');
  // Un código pedido hace poco (y que sigue valiendo) abre en su campo, con lo que
  // quede de la espera para reenviarlo
  const yaPedido = conCodigo && codigoPedidoHaceMs !== null;
  const esperaQueQueda = yaPedido
    ? Math.max(
        0,
        Math.ceil((ESPERA_PARA_REENVIAR_S * 1000 - codigoPedidoHaceMs) / 1000),
      )
    : 0;
  const [codigo, setCodigo] = useState('');
  const [codigoPedido, setCodigoPedido] = useState(yaPedido);
  // El código se gastó (la API lo aceptó) y lo de después falló: hay que pedir otro
  const [codigoGastado, setCodigoGastado] = useState(false);
  // Confirmado ya con un código cuya marca sigue viva: se continúa sin otro
  const [confirmado, setConfirmado] = useState(conCodigo && yaConfirmado);
  const [pidiendo, setPidiendo] = useState(false);
  // La espera para reenviar es una hora límite, no un contador: los intervalos se
  // frenan con la pestaña en segundo plano, y cada tick recalcula con la hora
  const [reenvioHasta, setReenvioHasta] = useState(() =>
    yaPedido ? reenvioHastaTras(codigoPedidoHaceMs) : 0,
  );
  const [segundos, setSegundos] = useState(esperaQueQueda);
  const [error, setError] = useState(null);
  const [comprobando, setComprobando] = useState(false);
  const inputRef = useRef(null);
  const enviarRef = useRef(null);
  const continuarRef = useRef(null);
  // Lo que responda un «Enviar código» de antes de cerrar ya no toca la ventana
  const peticion = useRef(0);
  // Una petición del código a la vez: un doble toque llega antes de que se pinte
  // el botón desactivado, y cada código anula el anterior (cupo de 3 por hora)
  const pidiendoAhora = useRef(false);
  // Cuál es la comprobación en curso: lo que responda una anterior, o una de antes de
  // cancelar, ya no toca la ventana (CodeRabbit en FE #1058)
  const comprobacion = useRef(0);
  const titulo = useId();
  const explicacion = useId();
  const campo = useId();

  // Cerrada desde fuera (dentro de la app de las tiendas, al volver de Google sin
  // vincular, ADR-014): olvida lo escrito y deja de «comprobar», o al abrirla otra
  // vez seguiría bloqueada y con la contraseña dentro. Al pintar y no en un
  // efecto, que es como React pide ajustar un estado a una prop
  const [estabaAbierta, setEstabaAbierta] = useState(isOpen);
  if (estabaAbierta !== isOpen) {
    setEstabaAbierta(isOpen);
    if (!isOpen) {
      setPassword('');
      setCodigo('');
      setCodigoPedido(false);
      setCodigoGastado(false);
      setPidiendo(false);
      setReenvioHasta(0);
      setSegundos(0);
      setError(null);
      setComprobando(false);
    } else {
      setCodigoPedido(yaPedido);
      setReenvioHasta(yaPedido ? reenvioHastaTras(codigoPedidoHaceMs) : 0);
      setSegundos(esperaQueQueda);
      setConfirmado(conCodigo && yaConfirmado);
    }
  }

  // Si cambia con qué se confirma con la ventana abierta (la API dijo otra cosa que
  // la copia del usuario), el foco va a lo que hay ahora
  const conCodigoAntes = useRef(conCodigo);
  useEffect(() => {
    if (conCodigoAntes.current === conCodigo) return;
    conCodigoAntes.current = conCodigo;
    if (!isOpen) return;
    const destino =
      conCodigo && !codigoPedido ? enviarRef.current : inputRef.current;
    destino?.focus();
  }, [conCodigo, isOpen, codigoPedido]);

  // Y lo que responda una comprobación de antes de ese cierre ya no toca la
  // ventana, como al cancelar (CodeRabbit en FE #109). En un efecto: un ref no se
  // cambia al pintar
  useEffect(() => {
    if (!isOpen) {
      comprobacion.current += 1;
      peticion.current += 1;
      pidiendoAhora.current = false;
    }
  }, [isOpen]);

  // La cuenta atrás para reenviar el código: cada segundo, y al volver a verse la
  // página, se recalcula con la hora. Un solo intervalo mientras dura
  const contando = segundos > 0;
  useEffect(() => {
    if (!contando) return undefined;
    const recalcula = () => setSegundos(segundosHasta(reenvioHasta));
    const intervalo = setInterval(recalcula, 1000);
    const alVerse = () => {
      if (document.visibilityState !== 'hidden') recalcula();
    };
    document.addEventListener('visibilitychange', alVerse);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener('visibilitychange', alVerse);
    };
  }, [contando, reenvioHasta]);

  // Gastado el código, el foco va a «Enviar código» (el campo ya no está)
  useEffect(() => {
    if (codigoGastado && !codigoPedido) enviarRef.current?.focus();
  }, [codigoGastado, codigoPedido]);

  // Mandado el código, el foco va a su campo
  useEffect(() => {
    if (codigoPedido && conCodigo) inputRef.current?.focus();
  }, [codigoPedido, conCodigo]);

  const cierra = () => {
    comprobacion.current += 1;
    peticion.current += 1;
    pidiendoAhora.current = false;
    setPassword('');
    setCodigo('');
    setCodigoPedido(false);
    setCodigoGastado(false);
    setPidiendo(false);
    setReenvioHasta(0);
    setSegundos(0);
    setError(null);
    setComprobando(false);
    onClose();
  };

  const pideElCodigo = async () => {
    if (
      pidiendoAhora.current ||
      segundos > 0 ||
      comprobando ||
      !alPedirElCodigo
    )
      return;
    const esta = ++peticion.current;
    pidiendoAhora.current = true;
    setPidiendo(true);
    setError(null);
    let fallo;
    try {
      fallo = await alPedirElCodigo();
    } catch (errorAlPedir) {
      registraElFallo(
        'ContrasenaParaGoogleModal.code-request-failed',
        'Reauthentication code request failed:',
        errorAlPedir,
      );
      fallo = 'edit.linkedAccounts.codeNotSent';
    } finally {
      if (esta === peticion.current) pidiendoAhora.current = false;
    }
    if (esta !== peticion.current) return;
    setPidiendo(false);
    if (fallo) {
      setError(fallo);
      return;
    }
    setCodigoPedido(true);
    setCodigoGastado(false);
    setCodigo('');
    setReenvioHasta(reenvioHastaTras(0));
    setSegundos(ESPERA_PARA_REENVIAR_S);
  };

  // Lo que se manda: la contraseña o, sin ella, el código entero. Ya confirmado,
  // no hay campo y el código está vacío: se manda vacío
  const conConfirmacion = conCodigo && confirmado;
  const secreto = conCodigo ? codigo : password;
  const listo = conCodigo
    ? conConfirmacion || (codigoPedido && codigo.length === LARGO_DEL_CODIGO)
    : password !== '';

  const envia = async (e) => {
    e.preventDefault();
    if (!listo || comprobando || pidiendo) return;
    const esta = ++comprobacion.current;
    setComprobando(true);
    setError(null);
    let fallo;
    try {
      fallo = await alConfirmar(secreto);
    } catch (errorAlComprobar) {
      registraElFallo(
        'ContrasenaParaGoogleModal.password-check-failed',
        'Password check failed:',
        errorAlComprobar,
      );
      fallo = conCodigo
        ? 'edit.linkedAccounts.codeCheckFailed'
        : 'edit.linkedAccounts.passwordCheckFailed';
    }
    if (esta !== comprobacion.current) return;
    // El código ya se gastó: se borra del campo (no se vuelve a mandar) y se vuelve
    // a «Enviar código», con la espera que quede
    const gastado =
      typeof fallo === 'object' && fallo !== null && fallo.codigoGastado;
    const clave =
      typeof fallo === 'object' && fallo !== null ? fallo.clave : fallo;
    if (gastado) {
      setCodigo('');
      setCodigoPedido(false);
      setConfirmado(false);
      setCodigoGastado(true);
    }
    if (clave) {
      setError(clave);
      setComprobando(false);
    } else if (gastado) {
      setComprobando(false);
    } else if (desvincular) {
      // Desvinculado: la página se queda, la ventana se cierra y olvida lo escrito
      cierra();
    }
  };

  const explicaciones = conCodigo ? EXPLICACION_CON_CODIGO : EXPLICACION;
  // «Ya se ha usado, pide otro» sobra si el aviso ya dice que se pida otro código
  const avisaDelGastado =
    codigoGastado && error !== 'edit.linkedAccounts.reauthExpiredCode';
  // Sin el código pedido no hay campo: el foco, al botón de pedirlo
  const sinCampo = conCodigo && !conConfirmacion && !codigoPedido;
  const conCampoDeCodigo = conCodigo && !conConfirmacion && codigoPedido;
  const CAMPO =
    'bg-fondo w-full rounded-lg border border-borde px-3 py-2 text-base text-tinta focus:outline-none focus-visible:border-tinta';

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={cierra}
      labelledBy={titulo}
      describedBy={explicacion}
      busy={comprobando || pidiendo}
      inicialRef={
        conConfirmacion ? continuarRef : sinCampo ? enviarRef : inputRef
      }
      testId="contrasena-para-google"
    >
      <form onSubmit={envia} className="p-6" noValidate>
        <h2 id={titulo} className="text-lg font-bold text-tinta mb-2">
          {t(
            conCodigo
              ? 'edit.linkedAccounts.codeTitle'
              : 'edit.linkedAccounts.passwordTitle',
          )}
        </h2>
        <p id={explicacion} className="text-sm text-tinta-suave mb-4">
          {t(
            (explicaciones[proveedor] ?? explicaciones.google)[
              desvincular ? 'desvincular' : 'vincular'
            ],
          )}
        </p>
        {!conCodigo && (
          <>
            <label
              htmlFor={campo}
              className="block text-sm font-medium text-tinta mb-1"
            >
              {t('edit.linkedAccounts.currentPassword')}
            </label>
            <input
              id={campo}
              ref={inputRef}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                // Lo escrito ya no es lo que falló
                setError(null);
              }}
              aria-invalid={error ? 'true' : 'false'}
              className={CAMPO}
            />
          </>
        )}
        {conConfirmacion && (
          <p
            data-testid="ya-confirmado"
            className="text-sm text-tinta-suave mb-1"
          >
            {t('edit.linkedAccounts.codeAlreadyConfirmed')}
          </p>
        )}
        {/* `aria-disabled` y no `disabled`: mientras espera, el foco puede estar en
            él (tras gastar un código) y un botón desactivado no lo admite */}
        {sinCampo && (
          <button
            ref={enviarRef}
            type="button"
            onClick={pideElCodigo}
            aria-disabled={pidiendo || segundos > 0 ? 'true' : 'false'}
            className="w-full min-h-11 px-4 py-2 rounded-boton text-sm font-semibold text-sobre-contraste transition-opacity hover:opacity-90 bg-contraste aria-disabled:opacity-50 aria-disabled:cursor-not-allowed"
          >
            {pidiendo
              ? t('edit.linkedAccounts.sendingCode')
              : segundos > 0
                ? t('edit.linkedAccounts.resendCodeIn', { segundos })
                : t('edit.linkedAccounts.sendCode')}
          </button>
        )}
        {conCampoDeCodigo && (
          <>
            <p
              data-testid="codigo-enviado-a"
              className="text-sm text-tinta-suave mb-3 break-words"
            >
              {correo
                ? t('edit.linkedAccounts.codeSentTo', { correo })
                : t('edit.linkedAccounts.codeSent')}
            </p>
            <label
              htmlFor={campo}
              className="block text-sm font-medium text-tinta mb-1"
            >
              {t('edit.linkedAccounts.codeLabel')}
            </label>
            <input
              id={campo}
              ref={inputRef}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              value={codigo}
              onChange={(e) => {
                // Solo los números ASCII que acepta la API, y como mucho 6. Sin
                // `maxLength`: pegar «123 456» o «123-456» cortaría el último número
                setCodigo(
                  e.target.value
                    .replace(/[^0-9]/g, '')
                    .slice(0, LARGO_DEL_CODIGO),
                );
                setError(null);
              }}
              aria-invalid={error ? 'true' : 'false'}
              className={`${CAMPO} tracking-[0.3em]`}
            />
          </>
        )}
        {(error || codigoGastado) && (
          <p role="alert" className="mt-2 text-sm text-error">
            {error && t(error)}
            {error && avisaDelGastado && ' '}
            {avisaDelGastado && t('edit.linkedAccounts.codeSpent')}
          </p>
        )}
        {conCampoDeCodigo && (
          <button
            type="button"
            onClick={pideElCodigo}
            disabled={pidiendo || segundos > 0 || comprobando}
            className="mt-3 min-h-11 text-sm font-semibold text-tinta underline enabled:cursor-pointer disabled:no-underline disabled:text-tinta-suave"
          >
            {pidiendo
              ? t('edit.linkedAccounts.sendingCode')
              : segundos > 0
                ? t('edit.linkedAccounts.resendCodeIn', { segundos })
                : t('edit.linkedAccounts.resendCode')}
          </button>
        )}
        <div className="mt-6 flex gap-3 justify-end">
          <button
            type="button"
            onClick={cierra}
            className={`px-4 py-2 rounded-boton text-sm font-semibold text-tinta border-[1.5px] border-tinta bg-fondo ${AL_PASAR}`}
          >
            {t('edit.linkedAccounts.cancel')}
          </button>
          {/* Sin el código pedido no hay nada que mandar: el botón es «Enviar código» */}
          {!sinCampo && (
            <button
              ref={continuarRef}
              type="submit"
              disabled={!listo || comprobando || pidiendo}
              className="px-4 py-2 rounded-boton text-sm font-semibold text-sobre-contraste transition-opacity hover:opacity-90 bg-contraste disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {comprobando
                ? t('edit.linkedAccounts.checking')
                : t(
                    desvincular
                      ? 'edit.linkedAccounts.unlink'
                      : 'edit.linkedAccounts.continue',
                  )}
            </button>
          )}
        </div>
      </form>
    </ModalShell>
  );
};

export default ContrasenaParaGoogleModal;
