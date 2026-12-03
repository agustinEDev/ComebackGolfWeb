import { useId } from 'react';

/**
 * «Desvincular» desactivado, con el motivo en un aviso al pasar el puntero o al
 * enfocarlo: lo comparten las filas de Google y de Apple de «Cuentas
 * vinculadas». Su nombre accesible es el que se ve («Desvincular»); el motivo
 * va como descripción (`aria-describedby`), sin `title`: el aviso propio ya lo
 * enseña, y el nativo lo repetía.
 *
 * @param {{texto: string, motivo: string}} props Ya traducidos
 */
const DesvincularBloqueado = ({ texto, motivo }) => {
  const idDelMotivo = useId();
  return (
    <div className="relative group">
      <button
        type="button"
        disabled
        aria-describedby={idDelMotivo}
        className="px-4 py-2 border border-linea bg-fondo text-tinta-suave text-sm font-semibold rounded-boton cursor-not-allowed opacity-60"
      >
        {texto}
      </button>
      <div
        id={idDelMotivo}
        className="absolute bottom-full right-0 mb-2 w-64 p-2 bg-contraste text-sobre-contraste text-xs rounded-boton opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity pointer-events-none"
      >
        {motivo}
      </div>
    </div>
  );
};

export default DesvincularBloqueado;
