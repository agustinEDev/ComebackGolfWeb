import { createContext, useContext } from 'react';

/**
 * La memoria de lo compartido de una pantalla montada (ADR-068): lo creado para
 * compartir y sus imágenes, por petición y tema. Con ella, cambiar de pestaña o
 * volver a abrir la hoja no repite el POST; al salir de la pantalla, se olvida.
 */
export const MemoriaDeLoCompartido = createContext(null);

/** La de la pantalla, o null fuera de un `ProveedorDeLoCompartido`. */
export const useMemoriaDeLoCompartido = () => useContext(MemoriaDeLoCompartido);
