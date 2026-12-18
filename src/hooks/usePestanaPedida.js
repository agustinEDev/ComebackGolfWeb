import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { pestanaPedida } from '../utils/pestanaDeLoCompartido';

/**
 * La pestaña que pide la navegación al entrar (`state.pestana`, la de «Ver en Comeback
 * Golf» en `/c/`), solo si es de la pantalla, y una sola vez: se lee al montar y se
 * quita del historial, así que recargar o volver atrás ya no la piden (ni la arrastra
 * lo que copie el `state`, como el mapa del hoyo). El resto del `state` se queda.
 *
 * @param {readonly string[]} pestanas las de la pantalla
 * @returns {string|null}
 */
export const usePestanaPedida = (pestanas) => {
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  const [pedida] = useState(() => pestanaPedida(state, pestanas));
  const porQuitar =
    typeof state === 'object' && state !== null && 'pestana' in state;
  useEffect(() => {
    if (!porQuitar) return;
    const resto = { ...state };
    delete resto.pestana;
    navigate(`${pathname}${search}`, { replace: true, state: resto });
  }, [porQuitar, state, pathname, search, navigate]);
  return pedida;
};
