/**
 * «Desvincular» desactivado, con el motivo en su etiqueta y en un aviso al
 * pasar el puntero o al enfocarlo: lo comparten las filas de Google y de Apple
 * de «Cuentas vinculadas».
 *
 * @param {{texto: string, motivo: string}} props Ya traducidos
 */
const DesvincularBloqueado = ({ texto, motivo }) => (
  <div className="relative group">
    <button
      type="button"
      disabled
      aria-label={motivo}
      title={motivo}
      className="px-4 py-2 border border-linea bg-fondo text-tinta-suave text-sm font-semibold rounded-boton cursor-not-allowed opacity-60"
    >
      {texto}
    </button>
    <div className="absolute bottom-full right-0 mb-2 w-64 p-2 bg-contraste text-sobre-contraste text-xs rounded-boton opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity pointer-events-none">
      {motivo}
    </div>
  </div>
);

export default DesvincularBloqueado;
