import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { escuchaLosToques } from '../utils/avisosDelMovil';
import { rutaInternaDelAviso } from '../utils/rutaDeUnAviso';

/**
 * Tocar un aviso del móvil lleva a su ruta, solo si es de esta web
 * (`rutaDeUnAviso`; web ADR-018). Va sin sesión también: sin ella, la ruta
 * protegida lleva a entrar y vuelve. Módulo propio y pequeño: lo monta
 * `App.jsx` en el arranque, y no tiene que arrastrar el resto de los avisos.
 */
export const useToquesEnLosAvisos = () => {
  const navigate = useNavigate();
  useEffect(
    () =>
      escuchaLosToques((ruta) => {
        const destino = rutaInternaDelAviso(ruta);
        if (destino) navigate(destino);
      }),
    [navigate],
  );
};
