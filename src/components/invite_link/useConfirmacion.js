import { useRef, useState } from 'react';
import customToast from '../../utils/toast';

/**
 * Una confirmación que manda algo al servidor: abierta (con lo que confirma),
 * enviando y su fallo. Se puede cerrar con la petición en vuelo: lo que llega
 * después no cierra ni toca OTRA confirmación abierta entretanto, y un fallo
 * con la suya ya cerrada sale flotando (decisión del 4 oct 2026).
 */
/**
 * @param {(abierta: boolean) => void} [alCambiar] - Para quien tenga que
 *   seguir pintándola mientras está abierta
 */
export const useConfirmacion = (alCambiar) => {
  const [abierta, setAbierta] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState(null);
  // Cada apertura es una distinta: así se sabe si lo que llega es suyo
  const actual = useRef(null);

  const abrir = (datos) => {
    actual.current = { datos };
    setAbierta(actual.current);
    alCambiar?.(true);
    setEnviando(false);
    setFallo(null);
  };

  const cerrar = () => {
    actual.current = null;
    alCambiar?.(false);
    setAbierta(null);
    setEnviando(false);
    setFallo(null);
  };

  /**
   * @param {() => Promise<unknown>} accion
   * @param {(error: unknown) => string} textoDelFallo
   * @returns {Promise<boolean>} Si salió bien
   */
  const ejecutar = async (accion, textoDelFallo) => {
    const esta = actual.current;
    setEnviando(true);
    setFallo(null);
    try {
      await accion();
      if (actual.current === esta) cerrar();
      return true;
    } catch (error) {
      const texto = textoDelFallo(error);
      if (esta && actual.current === esta) {
        setFallo(texto);
        setEnviando(false);
      } else {
        customToast.error(texto);
      }
      return false;
    }
  };

  return {
    abierta: abierta !== null,
    datos: abierta?.datos ?? null,
    enviando,
    fallo,
    abrir,
    cerrar,
    ejecutar,
  };
};
