import { useEffect } from 'react';
import { customToast } from '../utils/toast';
import { textoDeYaAnotados } from '../utils/textoDeYaAnotados';

/**
 * El aviso suave de los golpes guardados que no entraron porque el hoyo ya
 * tenía golpe (Agustín, 12 dic): informativo, no de error, uno por tanda; y
 * visto, se olvida para no repetirlo en el siguiente sondeo.
 */
export const useAvisoDeYaAnotados = ({
  t,
  idioma,
  yaAnotados,
  participantes,
  olvidaLosYaAnotados,
}) => {
  useEffect(() => {
    const texto = textoDeYaAnotados(t, yaAnotados, participantes, idioma);
    if (!texto) return;
    customToast.info(texto);
    // Los que se acaban de mostrar, no los que lleguen después
    olvidaLosYaAnotados?.(yaAnotados);
  }, [t, idioma, yaAnotados, participantes, olvidaLosYaAnotados]);
};
