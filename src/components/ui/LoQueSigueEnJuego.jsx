import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';

/**
 * Lo que impide eliminar una cuenta (2 dic 2026): cada competición o partida que
 * no ha terminado, con el papel de la cuenta en ella («organizador», «jugador»…).
 * La lista llega ya descrita por `bloqueosDelBorrado`.
 *
 * Con `conEnlaces`, cada una lleva a su página (la de quien elimina su cuenta,
 * para retirarse, terminarla o cancelarla); en el panel de administración, no.
 * Un nombre largo se parte donde haga falta: a 360 px no hay scroll lateral.
 *
 * @param {{
 *   bloqueos: Array<{clave: string, ruta: string|null, texto: {clave: string, valores: object}, papel: string}>|null,
 *   conEnlaces?: boolean,
 * }} props
 */
const LoQueSigueEnJuego = ({ bloqueos, conEnlaces = false }) => {
  const { t } = useTranslation('common');
  if (!bloqueos || bloqueos.length === 0) return null;

  return (
    <ul className="mt-2 space-y-1.5 text-sm text-tinta">
      {bloqueos.map((bloqueo) => {
        const nombre = t(bloqueo.texto.clave, bloqueo.texto.valores);
        return (
          <li key={bloqueo.clave} className="min-w-0 wrap-anywhere">
            {conEnlaces && bloqueo.ruta ? (
              <Link
                to={bloqueo.ruta}
                className="font-semibold text-tinta underline"
              >
                {nombre}
              </Link>
            ) : (
              <span className="font-semibold">{nombre}</span>
            )}
            <span className="text-tinta-suave"> · {t(bloqueo.papel)}</span>
          </li>
        );
      })}
    </ul>
  );
};

export default LoQueSigueEnJuego;
