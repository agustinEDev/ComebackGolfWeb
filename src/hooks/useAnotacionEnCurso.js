import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { useAuth } from './useAuth';
import {
  estadoDeEstaAnotacion,
  guardaLaAnotacionEnCurso,
  olvidaEstaAnotacionEnCurso,
  olvidaLaAnotacionEnCurso,
} from '../utils/anotacionEnCurso';

/**
 * La anotación apunta dónde está para volver a ella si iOS cierra la app, y al cargar
 * repone lo que apuntó: la pestaña, el hoyo y el mapa (11 nov 2026). Las tres
 * anotaciones lo usan; ninguna toca el almacenamiento.
 *
 * - Cuando la pantalla tiene sus datos (`cargada`), lee lo guardado de ESTA anotación y
 *   lo pone una sola vez: la pestaña si es una de las suyas, el hoyo (nunca más allá del
 *   último) y, ya en ese hoyo, el mapa si estaba abierto y la pantalla lo ofrece
 *   (`mapa.disponible`). Si el jugador se mueve antes, manda lo suyo.
 * - Solo después guarda, y cada cambio de pestaña, hoyo o mapa: antes, el hoyo 1 con el
 *   que arranca la pantalla pisaría el guardado.
 * - Al pasar a segundo plano y al volver renueva la hora: las 6 horas cuentan desde ahí.
 * - Terminada (o la tarjeta entregada) la olvida y deja de guardar.
 * - Al salir de la anotación (la pantalla se desmonta) la olvida si lo guardado es suyo:
 *   se dejó a propósito.
 *   Un cierre de iOS o una recarga no desmontan nada: lo guardado sigue.
 *
 * @param {{
 *   cargada: boolean, terminada: boolean,
 *   pestana: string, pestanas: string[], pestanaPedida?: string|null, alCambiarDePestana: (p: string) => void,
 *   hoyo: number, totalHoyos: number, alCambiarDeHoyo: (h: number) => void,
 *   mapa: {abierto: boolean, disponible: boolean, abrir: () => void},
 * }} anotacion
 */
export function useAnotacionEnCurso({
  cargada,
  terminada,
  pestana,
  pestanas,
  pestanaPedida = null,
  seVaParaVolver = null,
  alCambiarDePestana,
  hoyo,
  totalHoyos,
  alCambiarDeHoyo,
  mapa,
}) {
  const { user } = useAuth();
  const cuenta = user?.id ?? null;
  const { pathname, search } = useLocation();
  const ruta = `${pathname}${search}`;
  // Solo se leen y escriben en los efectos, que corren en este orden en cada pasada:
  // reponer, esperar a que la pantalla esté en lo repuesto, guardar
  const repuestaPara = useRef(null);
  // Lo repuesto mientras la pantalla no lo refleje: hasta entonces no se guarda, o el
  // hoyo 1 y la pestaña con los que arranca pisarían lo guardado (revisor, 11 nov 2026)
  const pendiente = useRef(null);
  // El hoyo en el que hay que abrir el mapa cuando la pantalla lo ofrezca (sus datos
  // pueden llegar en el siguiente sondeo): mientras, lo guardado sigue con el mapa
  const mapaPorAbrir = useRef(null);
  const ultimo = useRef(null);
  // Con una pestaña pedida al entrar: la guardada, que se sigue guardando mientras el
  // jugador no cambie de pestaña (si iOS mata la app, la vuelta abre en la suya)
  const conservada = useRef(null);
  const aqui = useRef({ pathname, search });
  const {
    abierto: mapaAbierto,
    disponible: mapaDisponible,
    abrir: abrirElMapa,
  } = mapa;

  // Una vez por anotación: también si la pantalla pasa de un partido a otro sin
  // desmontarse. Lo guardado se lee aquí, cuando la pantalla tiene sus datos
  useEffect(() => {
    if (!cargada || repuestaPara.current === ruta) return;
    repuestaPara.current = ruta;
    pendiente.current = null;
    conservada.current = null;
    const guardado =
      cuenta && !terminada
        ? estadoDeEstaAnotacion({ cuenta, pathname, search })
        : null;
    if (!guardado) return;
    const pestanaValida = pestanas.includes(guardado.pestana)
      ? guardado.pestana
      : null;
    // Con una pestaña pedida al entrar (un compartido), esa, y sin el mapa a pantalla
    // completa: el hoyo se repone igual, y la guardada se conserva
    if (pestanaPedida && pestanaValida)
      conservada.current = { pestana: pestanaValida, mientras: pestanaPedida };
    const pestanaRepuesta = pestanaPedida ? null : pestanaValida;
    if (pestanaRepuesta) alCambiarDePestana(pestanaRepuesta);
    const enElHoyo = Math.min(
      guardado.hoyo,
      Math.max(1, totalHoyos || guardado.hoyo),
    );
    alCambiarDeHoyo(enElHoyo);
    pendiente.current = {
      hoyo: enElHoyo,
      hoyoDeAntes: hoyo,
      pestana: pestanaRepuesta,
      mapa: pestanaPedida ? false : guardado.mapa,
    };
  }, [
    cargada,
    ruta,
    cuenta,
    terminada,
    pathname,
    search,
    pestanas,
    pestanaPedida,
    alCambiarDePestana,
    totalHoyos,
    alCambiarDeHoyo,
    hoyo,
  ]);

  useEffect(() => {
    const p = pendiente.current;
    if (!p) return;
    const enElHoyo = hoyo === p.hoyo;
    const enLaPestana = p.pestana === null || pestana === p.pestana;
    if (enElHoyo) p.hoyoVisto = true;
    if (enLaPestana) p.pestanaVista = true;
    // El jugador se movió (a otro hoyo u otra pestaña, también de vuelta a la de
    // antes) antes de que se repusiera todo: manda lo suyo
    const seMovio =
      (!enElHoyo && (p.hoyoVisto || hoyo !== p.hoyoDeAntes)) ||
      (!enLaPestana && p.pestanaVista);
    if (seMovio) {
      pendiente.current = null;
      return;
    }
    if (!enElHoyo || !enLaPestana) return;
    // El mapa, ya en su hoyo (abierto en otro mostraría el hoyo equivocado): queda
    // apuntado y lo abre el efecto de abajo, ahora o cuando la pantalla lo ofrezca
    if (p.mapa && !mapaAbierto) mapaPorAbrir.current = p.hoyo;
    pendiente.current = null;
  }, [cargada, hoyo, pestana, mapaAbierto]);

  // El mapa apuntado: se abre cuando la pantalla lo ofrece; si el jugador cambia de hoyo
  // o el mapa ya está abierto, se olvida. Abrirlo dos veces no apila nada
  useEffect(() => {
    if (mapaPorAbrir.current === null) return;
    if (hoyo !== mapaPorAbrir.current || mapaAbierto) {
      mapaPorAbrir.current = null;
      return;
    }
    if (mapaDisponible) abrirElMapa();
    // Con las dependencias del efecto que lo apunta: corre siempre justo detrás de él
  }, [cargada, hoyo, pestana, mapaDisponible, mapaAbierto, abrirElMapa]);

  useEffect(() => {
    if (terminada) {
      ultimo.current = null;
      olvidaLaAnotacionEnCurso();
      return;
    }
    const listo =
      repuestaPara.current === ruta &&
      pendiente.current === null &&
      cuenta !== null;
    const conMapa = Boolean(mapaAbierto) || mapaPorAbrir.current === hoyo;
    // En la pestaña pedida, la guardada; al cambiar el jugador de pestaña, la suya
    const c = conservada.current;
    if (c && pestana !== c.mientras) conservada.current = null;
    const pestanaAGuardar = conservada.current ? c.pestana : pestana;
    ultimo.current = listo
      ? {
          cuenta,
          pathname,
          search,
          pestana: pestanaAGuardar,
          hoyo,
          mapa: conMapa,
        }
      : null;
    if (ultimo.current) guardaLaAnotacionEnCurso(ultimo.current);
  }, [
    cargada,
    terminada,
    cuenta,
    ruta,
    pathname,
    search,
    pestana,
    hoyo,
    mapaAbierto,
  ]);

  // Al pasar a segundo plano y al volver, la hora de nuevo: las 6 horas cuentan desde la
  // última vez en la anotación, también si la app sigue viva horas en segundo plano
  useEffect(() => {
    const alCambiarDeVisibilidad = () => {
      if (ultimo.current) guardaLaAnotacionEnCurso(ultimo.current);
    };
    document.addEventListener('visibilitychange', alCambiarDeVisibilidad);
    return () =>
      document.removeEventListener('visibilitychange', alCambiarDeVisibilidad);
  }, []);

  // Salir de la anotación la olvida, si lo guardado es de ella (no lo de otra pestaña)
  useEffect(() => {
    aqui.current = { pathname, search };
  }, [pathname, search]);
  // …menos si se va a ver la tarjeta de otro desde su clasificación, para volver:
  // «atrás» repone el hoyo en el que iba, no el 1 (/code-review, 30 dic 2026)
  useEffect(
    () => () => {
      if (!seVaParaVolver?.current) olvidaEstaAnotacionEnCurso(aqui.current);
    },
    [seVaParaVolver],
  );
}
