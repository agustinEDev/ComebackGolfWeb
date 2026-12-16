const DIA_MS = 24 * 60 * 60 * 1000;
// Hasta cuándo se dice el día de la semana: más allá, ya no se sabe cuál
const DIAS_CON_SU_NOMBRE = 6;

const inicioDelDia = (fecha) =>
  new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()).getTime();

const nombreDelDia = (fecha, idioma) => {
  try {
    return new Intl.DateTimeFormat(idioma, { weekday: 'long' }).format(fecha);
  } catch {
    return null;
  }
};

/**
 * El mensaje de la invitación personal por WhatsApp (R1-R5): «Juan, te invito
 * a jugar en Abama el sábado con Comeback Golf:», y detrás el enlace. El campo
 * si se sabe; cuándo, «hoy» o el día de la semana de los próximos días, y si
 * no, nada. WhatsApp deja editarlo antes de mandarlo.
 *
 * @param {(clave: string, opciones?: object) => string} t - El de `invitations`
 * @param {{nombre: string, campo?: string|null, fecha?: string|null, ahora?: Date, idioma?: string}} datos
 * @returns {string}
 */
export const mensajeDeLaInvitacion = (
  t,
  { nombre, campo, fecha, ahora = new Date(), idioma },
) => {
  const dia = fecha ? new Date(fecha) : null;
  let when = '';
  if (dia && !Number.isNaN(dia.getTime())) {
    const faltan = Math.round(
      (inicioDelDia(dia) - inicioDelDia(ahora)) / DIA_MS,
    );
    if (faltan === 0) when = t('organiser.personal.today');
    else if (faltan > 0 && faltan <= DIAS_CON_SU_NOMBRE) {
      const suNombre = nombreDelDia(dia, idioma);
      if (suNombre) when = t('organiser.personal.onDay', { day: suNombre });
    }
  }
  return t('organiser.personal.message', {
    name: nombre,
    where: campo ? t('organiser.personal.where', { course: campo }) : '',
    when,
  });
};

/**
 * El de una invitación personal a un torneo (ADR-067): «Juan, te invito a la
 * Copa de Otoño con Comeback Golf:», y detrás el enlace.
 *
 * @param {(clave: string, opciones?: object) => string} t - El de `invitations`
 * @param {{nombre: string, torneo?: string|null}} datos
 * @returns {string}
 */
export const mensajeDelTorneo = (t, { nombre, torneo }) =>
  t('organiser.personal.messageCompetition', {
    name: nombre,
    competition: torneo ?? '',
  });

// La frase de cada freno, con cuántas admite (namespace `invitations`). Aquí
// y no aparte: lo comparten las mismas pantallas, sin otro trozo en el arranque
const FRASES = {
  INVITATION_RATE_LIMIT: 'errors.rateLimited',
  INVITATION_USER_RATE_LIMIT: 'errors.userRateLimited',
  INVITATION_EMAIL_DAILY_LIMIT: 'errors.emailDailyLimited',
};

/**
 * El aviso de un freno al invitar (429), el mismo por correo, por cuenta o
 * con una invitación personal: el de la competición por hora, el del
 * organizador (C7, B-03) y el de los correos de hoy (V-01), con cuántas
 * admite. Sin el número no hay frase: `failedToSend`. Si no es un freno de
 * invitaciones, `null` (el «espera un minuto» del 429 general es de otro
 * límite).
 *
 * @param {any} error
 * @returns {{clave: string, opciones?: {count: number}}|null}
 */
export const avisoDelLimiteDeInvitaciones = (error) => {
  const frase = FRASES[error?.errorCode];
  if (!frase) return null;
  const limite = error.data?.limit;
  return Number.isFinite(limite)
    ? { clave: frase, opciones: { count: limite } }
    : { clave: 'errors.failedToSend' };
};
