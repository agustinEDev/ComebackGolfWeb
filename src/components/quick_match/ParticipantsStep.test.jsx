import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import ParticipantsStep from './ParticipantsStep';

// «Volver a enviar» por dentro tiene sus propios tests: aquí, lo que recibe
vi.mock('../invite_link/InvitadoPorWhatsApp', async (importOriginal) => ({
  ...(await importOriginal()),
  default: (props) => (
    <div
      data-testid={`reenviar-${props.personalFor}`}
      data-props={Object.keys(props).sort().join(',')}
    />
  ),
}));

/**
 * El botón del hándicap del invitado enseña el índice como el resumen: un plus
 * guardado como «-2» se lee «+2.0» (FE #797). Lo guardado no cambia.
 *
 *   #   guardado | el botón
 *   ----|---------|----------------------------
 *   H1  '-2'     | «+2.0»
 *   H2  '12.4'   | «12.4»
 *   H3  '0'      | «0.0»
 *   H4  ''       | el texto de «hándicap» de siempre
 *   H5  '-' / '2a' / '  ' | el texto de siempre, y en el gris del texto de ayuda:
 *                 el color sigue a lo que se enseña, no a que haya algo guardado
 */
const Paso = ({ handicap, ...props }) => (
  <ParticipantsStep
    t={(clave) => clave}
    currentUser={{ id: 'u1' }}
    participants={[]}
    capacity={4}
    rosterFull={false}
    isTeamFormat={false}
    isFreePlay
    selectedTeam="A"
    onSelectedTeamChange={vi.fn()}
    participantTab="guest"
    onParticipantTabChange={vi.fn()}
    availableFriends={[]}
    courseTees={[]}
    onAddFriend={vi.fn()}
    guestForm={{ firstName: '', lastName: '', handicap }}
    onGuestFirstNameChange={vi.fn()}
    onGuestLastNameChange={vi.fn()}
    onAddGuest={vi.fn()}
    onOpenGuestHandicapPanel={vi.fn()}
    guestTeeKey=""
    onGuestTeeKeyChange={vi.fn()}
    onRemoveParticipant={vi.fn()}
    isProcessing={false}
    onBack={vi.fn()}
    onClose={vi.fn()}
    onNext={vi.fn()}
    {...props}
  />
);

const pinta = (handicap) => render(<Paso handicap={handicap} />);

const boton = () => screen.getByTestId('quick-match-guest-handicap-button');

describe('ParticipantsStep · hándicap del invitado', () => {
  it.each([
    ['-2', '+2.0'],
    ['12.4', '12.4'],
    ['0', '0.0'],
  ])('H1-H3: guardado %s se lee %s', (guardado, visto) => {
    pinta(guardado);

    expect(boton()).toHaveTextContent(visto);
    expect(boton()).toHaveClass('text-tinta');
  });

  it('H4: sin hándicap enseña el texto de siempre', () => {
    pinta('');

    expect(boton()).toHaveTextContent('create.participants.guestHandicap');
    expect(boton()).toHaveClass('text-tinta-suave');
  });
});

describe('ParticipantsStep · el color sigue al texto (revisión del 21 oct)', () => {
  it.each(['-', '2a', '  '])(
    'H5: con %j, que no es un índice, el texto y el color de ayuda',
    (guardado) => {
      pinta(guardado);

      expect(boton()).toHaveTextContent('create.participants.guestHandicap');
      expect(boton()).toHaveClass('text-tinta-suave');
      expect(boton()).not.toHaveClass('text-tinta');
    },
  );
});

describe('ParticipantsStep · amigos o invitado son pestañas (FE #658)', () => {
  const ConEstado = () => {
    const [pestana, setPestana] = useState('friends');
    return (
      <Paso
        handicap=""
        participantTab={pestana}
        onParticipantTabChange={setPestana}
      />
    );
  };

  it('T1: barra con nombre, panel nombrado por su pestaña y las flechas', () => {
    render(<ConEstado />);

    const barra = screen.getByRole('tablist', {
      name: 'create.participants.tabsLabel',
    });
    const [amigos, invitado] = within(barra).getAllByRole('tab');
    expect(amigos).toBe(screen.getByTestId('quick-match-tab-friends'));
    expect(amigos).toHaveAttribute('aria-selected', 'true');
    expect(invitado).toHaveAttribute('tabindex', '-1');
    const panel = screen.getByRole('tabpanel', {
      name: 'create.participants.tabFriends',
    });
    expect(amigos).toHaveAttribute('aria-controls', panel.id);
    expect(
      within(panel).getByText('create.participants.noFriends'),
    ).toBeInTheDocument();
    // La lista se desplaza: el panel entra en el tabulador para poder hacerlo
    expect(panel).toHaveAttribute('tabindex', '0');

    fireEvent.keyDown(amigos, { key: 'ArrowLeft' });

    expect(invitado).toHaveAttribute('aria-selected', 'true');
    expect(invitado).toHaveFocus();
    const formulario = screen.getByRole('tabpanel', {
      name: 'create.participants.tabGuest',
    });
    expect(formulario.tagName).toBe('FORM');
    // Un formulario: sus campos ya son paradas, el panel no
    expect(formulario).not.toHaveAttribute('tabindex');
    expect(
      within(formulario).getByTestId('quick-match-guest-first-name'),
    ).toBeInTheDocument();
  });
});

describe('ParticipantsStep · anillo de foco (22 oct)', () => {
  it('F2: el botón del hándicap enseña el anillo con el teclado y no al pulsar', () => {
    pinta('');
    expect(boton()).toHaveClass(
      'focus-visible:ring-2',
      'focus-visible:ring-tinta',
    );
    expect(boton().className).not.toMatch(/(^|\s)focus:ring/);
  });
});

/**
 * El hueco para el enlace de WhatsApp (ADR-066), en la pestaña del invitado:
 *
 *   #   caso                              | qué se ve
 *   ----|---------------------------------|------------------------------------
 *   W1  casilla sin marcar                | apellidos obligatorios, «Añadir invitado»
 *   W2  marcar la casilla                 | avisa con `true`
 *   W3  casilla marcada                   | apellidos opcionales, «Reservar hueco», la pista
 *   W4  un hueco en la lista              | «Por WhatsApp» en vez de «Invitado»
 */
describe('ParticipantsStep · hueco para el enlace', () => {
  const casilla = () => screen.getByTestId('quick-match-guest-reserved');
  const apellidos = () => screen.getByTestId('quick-match-guest-last-name');

  it('W1: sin marcar, un invitado de siempre', () => {
    render(<Paso handicap="" />);
    expect(casilla()).not.toBeChecked();
    expect(apellidos()).toBeRequired();
    expect(screen.getByTestId('quick-match-add-guest')).toHaveTextContent(
      'create.participants.addGuest',
    );
    expect(
      screen.queryByText('create.participants.reservedHint'),
    ).not.toBeInTheDocument();
  });

  it('W1b: en un campo sin barras, WhatsApp deshabilitado y explicado', () => {
    const { rerender } = render(<Paso handicap="" sinBarrasParaWhatsApp />);
    expect(casilla()).toBeDisabled();
    expect(
      screen.getByTestId('quick-match-whatsapp-sin-barras'),
    ).toHaveTextContent('create.participants.whatsappNeedsTees');
    expect(screen.getByTestId('quick-match-guest-manual')).toBeEnabled();
    rerender(<Paso handicap="" />);
    expect(casilla()).toBeEnabled();
    expect(
      screen.queryByTestId('quick-match-whatsapp-sin-barras'),
    ).not.toBeInTheDocument();
  });

  it('W2: marcarla avisa', () => {
    const onGuestReservedChange = vi.fn();
    render(<Paso handicap="" onGuestReservedChange={onGuestReservedChange} />);
    fireEvent.click(casilla());
    expect(onGuestReservedChange).toHaveBeenCalledWith(true);
  });

  const porWhatsApp = {
    firstName: 'Juan',
    lastName: '',
    handicap: '',
    reserved: true,
  };

  it('W3: por WhatsApp, basta el nombre; sin hándicap; «Añadir y enviar» con su enlace listo', () => {
    render(
      <Paso handicap="" guestForm={porWhatsApp} estadoDeWhatsApp="listo" />,
    );
    expect(casilla()).toBeChecked();
    expect(apellidos()).not.toBeRequired();
    expect(apellidos()).toHaveAttribute(
      'placeholder',
      'create.participants.guestLastNameOptional',
    );
    const boton = screen.getByTestId('quick-match-add-guest');
    expect(boton).toHaveTextContent('create.participants.addReserved');
    expect(boton).toBeEnabled();
    expect(
      screen.queryByTestId('quick-match-guest-handicap-button'),
    ).toBeNull();
    expect(
      screen.getByText('create.participants.reservedHint'),
    ).toBeInTheDocument();
  });

  it('W3b: con su enlace aún preparándose, el botón espera deshabilitado', () => {
    render(
      <Paso
        handicap=""
        guestForm={porWhatsApp}
        estadoDeWhatsApp="preparando"
      />,
    );
    const boton = screen.getByTestId('quick-match-add-guest');
    expect(boton).toBeDisabled();
    expect(boton).toHaveTextContent('create.participants.whatsappPreparing');
  });

  it('W3c: si no se pudo preparar, lo dice y «Reintentar»', () => {
    const onRetryWhatsApp = vi.fn();
    render(
      <Paso
        handicap=""
        guestForm={porWhatsApp}
        estadoDeWhatsApp="fallo"
        onRetryWhatsApp={onRetryWhatsApp}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'create.participants.whatsappFailed',
    );
    expect(screen.getByTestId('quick-match-add-guest')).toBeDisabled();
    fireEvent.click(
      screen.getByRole('button', { name: 'create.participants.whatsappRetry' }),
    );
    expect(onRetryWhatsApp).toHaveBeenCalled();
  });

  it('W3d: a mano, con su hándicap y el botón de siempre', () => {
    render(<Paso handicap="" />);
    expect(
      screen.getByTestId('quick-match-guest-handicap-button'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('quick-match-add-guest')).toHaveTextContent(
      'create.participants.addGuest',
    );
  });

  it('W4: un hueco en la lista dice «Por WhatsApp»', () => {
    render(
      <Paso
        handicap=""
        participants={[
          {
            participantId: 'invitado-1',
            userId: null,
            name: 'Juan',
            isGuest: true,
            reservedForLink: true,
          },
          {
            participantId: 'invitado-2',
            userId: null,
            name: 'Ana Gil',
            isGuest: true,
          },
        ]}
      />,
    );
    const filas = screen.getAllByRole('listitem');
    expect(
      within(filas[0]).getByText('create.participants.reservedBadge'),
    ).toBeInTheDocument();
    expect(
      within(filas[0]).queryByText('create.participants.guestBadge'),
    ).not.toBeInTheDocument();
    expect(
      within(filas[1]).getByText('create.participants.guestBadge'),
    ).toBeInTheDocument();
  });

  it('W5: «Volver a enviar» con su sitio y su mensaje, sin teléfono', () => {
    render(
      <Paso
        handicap=""
        idDeLaPartidaGuardada="qm-1"
        mensajeDeWhatsApp={(n) => n}
        participants={[
          {
            participantId: 's1',
            userId: null,
            name: 'Juan',
            isGuest: true,
            reservedForLink: true,
          },
        ]}
      />,
    );
    expect(screen.getByTestId('reenviar-s1')).toHaveAttribute(
      'data-props',
      'como,conNombre,mensaje,nombre,personalFor,targetId,targetKind,yaEnviado',
    );
  });

  it('W6: si no se pudo preparar, su aviso; por demasiadas seguidas (429), el suyo', () => {
    const reservado = {
      firstName: '',
      lastName: '',
      handicap: '',
      reserved: true,
    };
    const { rerender } = render(
      <Paso handicap="" guestForm={reservado} estadoDeWhatsApp="fallo" />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'create.participants.whatsappFailed',
    );
    rerender(
      <Paso
        handicap=""
        guestForm={reservado}
        estadoDeWhatsApp="fallo"
        demasiadasDeWhatsApp
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'create.participants.whatsappTooMany',
    );
  });

  it('W7: en parejas, el equipo lleno no se puede elegir; el marcado, aunque lleno, nunca queda deshabilitado', () => {
    const onSelectedTeamChange = vi.fn();
    const { rerender } = render(
      <Paso
        handicap=""
        isTeamFormat
        isFreePlay={false}
        selectedTeam="B"
        equiposLlenos={{ A: true, B: false }}
        onSelectedTeamChange={onSelectedTeamChange}
      />,
    );
    expect(screen.getByTestId('quick-match-team-A')).toBeDisabled();
    expect(screen.getByTestId('quick-match-team-B')).toBeEnabled();
    fireEvent.click(screen.getByTestId('quick-match-team-A'));
    expect(onSelectedTeamChange).not.toHaveBeenCalled();
    rerender(
      <Paso
        handicap=""
        isTeamFormat
        isFreePlay={false}
        selectedTeam="A"
        equiposLlenos={{ A: true, B: false }}
        onSelectedTeamChange={onSelectedTeamChange}
      />,
    );
    expect(screen.getByTestId('quick-match-team-A')).toBeEnabled();
  });

  it('W8: el tope de enlaces del día: su aviso y sin «Reintentar»', () => {
    const reservado = {
      firstName: '',
      lastName: '',
      handicap: '',
      reserved: true,
    };
    render(
      <Paso
        handicap=""
        guestForm={reservado}
        estadoDeWhatsApp="fallo"
        topeDelDiaDeWhatsApp
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'create.participants.whatsappDailyLimit',
    );
    expect(
      screen.queryByRole('button', {
        name: 'create.participants.whatsappRetry',
      }),
    ).toBeNull();
  });

  it('W9: el equipo de este sitio, lleno solo por su reserva, se puede elegir; uno lleno de jugadores, no', () => {
    render(
      <Paso
        handicap=""
        isTeamFormat
        isFreePlay={false}
        selectedTeam="B"
        equiposLlenos={{ A: true, B: false }}
        equipoDelSitio="A"
      />,
    );
    expect(screen.getByTestId('quick-match-team-A')).toBeEnabled();
  });
});
