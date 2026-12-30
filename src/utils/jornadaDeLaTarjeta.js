/** «sáb 12 oct · Mañana»: la jornada de una tarjeta, en el idioma de quien mira. */
export const jornadaDe = (tarjeta, t, idioma) => {
  // Fecha de calendario, sin zona: leída y escrita en UTC, es el mismo día
  // en el huso de quien mire
  const dia = new Date(`${tarjeta.roundDate}T00:00:00Z`);
  const fecha = Number.isNaN(dia.getTime())
    ? tarjeta.roundDate
    : new Intl.DateTimeFormat(idioma, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      }).format(dia);
  // Una sesión que no se conoce (o que no llega) no se pinta como clave cruda
  const sesion = tarjeta.sessionType
    ? t(`partida.session.${tarjeta.sessionType}`, { defaultValue: '' })
    : '';
  // Lo que falte (una fecha nula, una sesión sin nombre) no se pinta
  return [fecha, sesion].filter(Boolean).join(' · ');
};
