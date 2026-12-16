import { useEffect, useState } from 'react';
import {
  BOTON_SECUNDARIO_DE_WHATSAPP,
  BOTON_DE_WHATSAPP,
} from '../ui/clasesDeComportamiento';
import { useTranslation } from 'react-i18next';
import { BookUser, Send } from 'lucide-react';
import {
  compartirEnlace,
  direccionDeWhatsApp,
  eligeDeLaAgenda,
  hayAgenda,
} from '../../utils/compartirEnlace';
import {
  getFreshMyInviteLinkUseCase,
  getMyInviteLinkUseCase,
  rotateInviteLinkUseCase,
} from '../../composition/enlacesDeInvitacion';
import { InviteTargetKind } from '../../domain/value_objects/InviteLink';
import { useSinConexion } from '../../hooks/useSinConexion';

/**
 * «Elegir de la agenda» (Chrome de Android): solo el nombre de un contacto.
 * Donde el navegador no deja, no sale.
 *
 * @param {{etiqueta: string, alElegir: (contacto: {firstName: string, lastName: string}) => void, testId?: string, disabled?: boolean}} props
 */
export const BotonDeLaAgenda = ({
  etiqueta,
  alElegir,
  testId,
  disabled = false,
}) =>
  hayAgenda() ? (
    <button
      type="button"
      disabled={disabled}
      onClick={() =>
        eligeDeLaAgenda().then((contacto) => {
          if (contacto) alElegir(contacto);
        })
      }
      data-testid={testId}
      className={`w-full ${BOTON_SECUNDARIO_DE_WHATSAPP}`}
    >
      <BookUser aria-hidden="true" className="size-4" />
      {etiqueta}
    </button>
  ) : null;

/**
 * Un enlace personal NUEVO para el sitio que se acaba de liberar (ADR-067: el
 * creador libera y saca otro): el de antes ya se usó, así que se pide el vivo
 * y, si está usado, se saca otro (el usado deja de valer). Se prepara
 * cuando `prepara` (quien crea lo pidió: desplegó el panel o acaba de
 * liberarlo), ANTES del toque: «Enviar otro enlace» abre la hoja de compartir
 * (o WhatsApp Web) con el mensaje y el enlace, y el contacto se elige en
 * WhatsApp; si la hoja falla, «Abrir WhatsApp». Sin conexión no se pide: lo
 * dice, y se pide al volver.
 *
 * @param {{quickMatchId: string, participantId: string, slot: string, mensaje: string, prepara?: boolean}} props
 */
export const OtroEnlace = ({
  quickMatchId,
  participantId,
  slot,
  mensaje,
  prepara = true,
}) => {
  const { t } = useTranslation('invitations');
  const [lectura, setLectura] = useState({ enlace: null, fallo: false });
  const [vuelta, setVuelta] = useState(0);
  const [sinHoja, setSinHoja] = useState(false);
  const sinConexion = useSinConexion();
  const { enlace, fallo } = lectura;
  // Ni se pide ni se saca otro sin que lo pida quien crea, ni sin red
  const sePide = prepara && !sinConexion;

  useEffect(() => {
    if (!sePide) return undefined;
    let vale = true;
    // Con su estado de ahora (sin lo guardado), y sin sacar otro si mientras
    // tanto se plegó o se fue la red (uno ya empezado no se cancela)
    getFreshMyInviteLinkUseCase
      .execute(InviteTargetKind.QUICK_MATCH, quickMatchId, participantId)
      .then((vivo) => {
        if (!vale) return null;
        return vivo.usedAt ? rotateInviteLinkUseCase.execute(vivo.id) : vivo;
      })
      .then(
        (nuevo) => {
          if (vale && nuevo) setLectura({ enlace: nuevo, fallo: false });
        },
        () => {
          if (vale) setLectura({ enlace: null, fallo: true });
        },
      );
    return () => {
      vale = false;
    };
  }, [quickMatchId, participantId, vuelta, sePide]);

  const enviar = () => {
    setSinHoja(false);
    compartirEnlace({ texto: mensaje, url: enlace.url }).then((como) =>
      setSinHoja(como === 'fallo'),
    );
  };

  return (
    <li
      className="flex flex-col gap-2"
      data-testid={`otro-enlace-${participantId}`}
    >
      <span className="text-sm text-tinta break-words">
        {t('organiser.slots.releasedRow', { slot })}
      </span>
      {sinConexion && !enlace && (
        <p role="status" className="text-sm text-tinta-suave">
          {t('organiser.slots.errors.offline')}
        </p>
      )}
      {fallo ? (
        <span className="flex flex-wrap items-center gap-3">
          <span role="alert" className="text-sm text-error">
            {t('organiser.errors.generic')}
          </span>
          <button
            type="button"
            onClick={() => {
              setLectura({ enlace: null, fallo: false });
              setSinHoja(false);
              setVuelta((n) => n + 1);
            }}
            className={BOTON_SECUNDARIO_DE_WHATSAPP}
          >
            {t('organiser.retry')}
          </button>
        </span>
      ) : (
        <button
          type="button"
          disabled={!enlace}
          onClick={enviar}
          aria-label={t('organiser.slots.sendNewAria', { slot })}
          className={`self-start ${BOTON_DE_WHATSAPP}`}
        >
          {enlace ? t('organiser.slots.sendNew') : t('organiser.loading')}
        </button>
      )}
      {sinHoja && enlace && (
        <p role="status" className="text-sm text-tinta">
          {t('organiser.shareFailed')}{' '}
          <button
            type="button"
            onClick={() =>
              globalThis.open(
                direccionDeWhatsApp(mensaje, enlace.url),
                '_blank',
                'noopener,noreferrer',
              )
            }
            className="min-h-11 font-semibold underline"
          >
            {t('organiser.openWhatsApp')}
          </button>
        </p>
      )}
    </li>
  );
};

/**
 * Alguien invitado por WhatsApp que aún no ha entrado (ADR-067): su enlace
 * PERSONAL se tiene antes del toque (la hoja de compartir sale del mismo
 * toque; tras un `await` el navegador la bloquea), guardado un rato en memoria
 * por destino (`CachedInviteLinkRepository`). «Enviar por WhatsApp» abre la
 * hoja de compartir (o WhatsApp Web) con el mensaje y el enlace ya escritos,
 * y el contacto se elige en WhatsApp (el teléfono no se usa nunca); si falla,
 * «Abrir WhatsApp». Después, «Volver a enviar». Si ya lo
 * usó, «Ya ha entrado» y nada que enviar.
 *
 * @param {Object} props
 * @param {string} props.targetKind - Un valor de `InviteTargetKind`
 * @param {string} props.targetId - El torneo o la partida
 * @param {string} props.personalFor - Su invitación o su sitio
 * @param {string} props.nombre
 * @param {string} props.mensaje - El texto que va delante del enlace
 * @param {boolean} [props.conNombre] - Pintar su nombre con «Por WhatsApp»
 *   (en las listas ya lo dice su fila)
 * @param {'li'|'div'} [props.como] - El elemento que lo contiene
 * @param {boolean} [props.yaEnviado] - Si ya se le mandó (dice «Volver a enviar»)
 */
const InvitadoPorWhatsApp = ({
  targetKind,
  targetId,
  personalFor,
  nombre,
  mensaje,
  conNombre = true,
  como: Elemento = 'li',
  yaEnviado = false,
}) => {
  const { t } = useTranslation('invitations');
  const [lectura, setLectura] = useState({ enlace: null, fallo: false });
  const [vuelta, setVuelta] = useState(0);
  const [enviado, setEnviado] = useState(yaEnviado);
  const [sinHoja, setSinHoja] = useState(false);
  const { enlace, fallo } = lectura;

  useEffect(() => {
    let vale = true;
    getMyInviteLinkUseCase.execute(targetKind, targetId, personalFor).then(
      (leido) => {
        if (vale) setLectura({ enlace: leido, fallo: false });
      },
      () => {
        if (vale) setLectura({ enlace: null, fallo: true });
      },
    );
    return () => {
      vale = false;
    };
  }, [targetKind, targetId, personalFor, vuelta]);

  const reintenta = () => {
    setLectura({ enlace: null, fallo: false });
    setVuelta((n) => n + 1);
  };

  const abrirWhatsApp = () =>
    globalThis.open(
      direccionDeWhatsApp(mensaje, enlace.url),
      '_blank',
      'noopener,noreferrer',
    );

  const enviar = () => {
    setEnviado(true);
    setSinHoja(false);
    compartirEnlace({ texto: mensaje, url: enlace.url }).then((como) =>
      setSinHoja(como === 'fallo'),
    );
  };

  return (
    <Elemento
      className="flex flex-col gap-2"
      data-testid={`invitado-por-whatsapp-${personalFor}`}
    >
      {conNombre && (
        <span className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-tinta">
          <span className="min-w-0 font-medium break-words">{nombre}</span>
          <span className="shrink-0 rounded border border-current px-1.5 py-0.5 text-xs text-tinta-suave">
            {t('organiser.slots.byWhatsApp')}
          </span>
        </span>
      )}

      {!enlace && !fallo && (
        <p role="status" className="text-sm text-tinta-suave">
          {t('organiser.loading')}
        </p>
      )}
      {fallo && (
        <span className="flex flex-wrap items-center gap-3">
          <span role="alert" className="text-sm text-error">
            {t('organiser.errors.generic')}
          </span>
          <button
            type="button"
            onClick={reintenta}
            className={BOTON_SECUNDARIO_DE_WHATSAPP}
          >
            {t('organiser.retry')}
          </button>
        </span>
      )}

      {enlace?.usedAt && (
        <p className="text-sm font-medium text-tinta">
          {t('organiser.slots.alreadyIn', { name: nombre })}
        </p>
      )}
      {enlace && !enlace.usedAt && (
        <button
          type="button"
          onClick={enviar}
          aria-label={t(
            enviado ? 'organiser.slots.resendAria' : 'organiser.slots.sendAria',
            { name: nombre },
          )}
          className={`self-start ${BOTON_DE_WHATSAPP}`}
        >
          <Send aria-hidden="true" className="size-4" />
          {t(enviado ? 'organiser.slots.resend' : 'organiser.slots.send')}
        </button>
      )}
      {sinHoja && (
        <p role="status" className="text-sm text-tinta">
          {t('organiser.shareFailed')}{' '}
          <button
            type="button"
            onClick={abrirWhatsApp}
            className="min-h-11 font-semibold underline"
          >
            {t('organiser.openWhatsApp')}
          </button>
        </p>
      )}
    </Elemento>
  );
};

export default InvitadoPorWhatsApp;
