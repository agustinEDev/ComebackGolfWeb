import { useState } from 'react';
import { MemoriaDeLoCompartido } from './memoriaDeLoCompartido';

/**
 * Da a los botones de compartir de una pantalla una memoria común, que dura lo que
 * la pantalla está montada (`memoriaDeLoCompartido`). Va en cada página con
 * «Compartir» y pestañas: no en el arranque.
 */
const ProveedorDeLoCompartido = ({ children }) => {
  const [memoria] = useState(() => ({}));
  return (
    <MemoriaDeLoCompartido.Provider value={memoria}>
      {children}
    </MemoriaDeLoCompartido.Provider>
  );
};

export default ProveedorDeLoCompartido;
