import { AL_PASAR } from '../ui/clasesDeComportamiento';
import { useEffect, useId, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';

/**
 * Las acciones de la ficha de competición (FE #705).
 *
 * Había hasta siete botones del mismo peso en seis colores —verde, naranja,
 * azul, rojo, morado y gris—, envueltos en dos filas: todos gritaban igual de
 * fuerte, así que ninguno destacaba y el que de verdad tocaba en ese momento
 * se perdía entre los demás.
 *
 * Aquí se ofrece **una** acción, la del momento, y el resto vive en un menú.
 * Quién es «la del momento» lo decide `siguientePasoDeLaCompeticion`, para que
 * esa regla se pueda probar como la tabla de estados que es.
 *
 * El menú se escribe a mano: no hay librería de menús en el proyecto y traer
 * una para esto engordaría el paquete, que tiene presupuesto en el CI.
 *
 * @param {Object} props
 * @param {{id: string, label: string, onClick: Function, icon?: Function}|null} props.principal
 * @param {Array} props.acciones - Las de gestionar, dentro del menú
 * @param {Array} props.destructivas - Las que no tienen vuelta atrás
 * @param {Function} props.t
 */
const AccionesDeLaFicha = ({
  principal,
  acciones = [],
  destructivas = [],
  t,
}) => {
  const [abierto, setAbierto] = useState(false);
  const contenedor = useRef(null);
  const disparador = useRef(null);
  const idDelMenu = useId();

  // Al cerrarlo desde dentro —Escape o una acción— el foco vuelve al botón:
  // si no, quien va con teclado se queda sin sitio en la página. Al pulsar
  // fuera no, porque ahí el foco ya está donde se ha pulsado
  const cerrarYVolver = () => {
    setAbierto(false);
    disparador.current?.focus();
  };

  useEffect(() => {
    if (!abierto) return undefined;

    const alPulsarFuera = (evento) => {
      if (!contenedor.current?.contains(evento.target)) setAbierto(false);
    };
    const alEscapar = (evento) => {
      if (evento.key === 'Escape') cerrarYVolver();
    };

    document.addEventListener('mousedown', alPulsarFuera);
    document.addEventListener('keydown', alEscapar);
    return () => {
      document.removeEventListener('mousedown', alPulsarFuera);
      document.removeEventListener('keydown', alEscapar);
    };
  }, [abierto]);

  const hayMenu = acciones.length > 0 || destructivas.length > 0;
  if (!principal && !hayMenu) return null;

  const elegir = (accion) => {
    cerrarYVolver();
    accion.onClick();
  };

  const filaDelMenu = (accion, destructiva) => {
    const Icono = accion.icon;
    return (
      <button
        key={accion.id}
        type="button"
        role="menuitem"
        data-testid={`accion-${accion.id}`}
        onClick={() => elegir(accion)}
        disabled={accion.disabled}
        className={`flex min-h-11 w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-medium hover:bg-tarjeta disabled:opacity-50 ${
          destructiva ? 'text-error' : 'text-tinta'
        }`}
      >
        {Icono && <Icono className="h-4 w-4 shrink-0" />}
        <span>{accion.label}</span>
      </button>
    );
  };

  const IconoPrincipal = principal?.icon;

  return (
    <div ref={contenedor} className="flex items-center gap-2">
      {principal && (
        <button
          type="button"
          data-testid="accion-principal"
          onClick={principal.onClick}
          disabled={principal.disabled}
          // `min-w-0` y el texto partible: con la letra grande de Android
          // «Invitaciones» y el «···» no cabían a 360 px y la ficha entera se
          // desplazaba de lado (2 dic 2026)
          className="btn-primary flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 disabled:opacity-50 sm:flex-none"
        >
          {IconoPrincipal && <IconoPrincipal className="h-4 w-4 shrink-0" />}
          <span className="min-w-0 break-words text-center">
            {principal.label}
          </span>
        </button>
      )}

      {hayMenu && (
        <div className="relative shrink-0">
          <button
            ref={disparador}
            type="button"
            data-testid="menu-acciones"
            onClick={() => setAbierto((estaba) => !estaba)}
            aria-haspopup="menu"
            aria-expanded={abierto}
            aria-controls={abierto ? idDelMenu : undefined}
            aria-label={t('detail.actions.more')}
            className={`flex h-11 w-11 items-center justify-center rounded-full border-[1.5px] border-tinta bg-fondo text-tinta ${AL_PASAR}`}
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>

          {abierto && (
            <div
              id={idDelMenu}
              role="menu"
              // Sin principal el «···» queda en el borde izquierdo: abrirse
              // hacia la izquierda lo sacaba de la pantalla (FE #729). Con ella,
              // desde `sm` la principal ya no ocupa todo el ancho y pasa lo mismo
              className={`absolute ${principal ? 'right-0 sm:right-auto sm:left-0' : 'left-0'} z-20 mt-2 w-60 overflow-hidden rounded-tarjeta border border-linea bg-fondo py-1 shadow-lg`}
            >
              {acciones.map((accion) => filaDelMenu(accion, false))}
              {destructivas.length > 0 && acciones.length > 0 && (
                <div
                  data-testid="separador-destructivas"
                  className="my-1 border-t border-linea"
                />
              )}
              {destructivas.map((accion) => filaDelMenu(accion, true))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AccionesDeLaFicha;
