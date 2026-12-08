import { useId } from 'react';
import { Bell, Check, Moon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ModalShell, { CAJA_CENTRADA_SI_CABE } from '../ui/ModalShell';

// Lo que avisa, en el orden de la decisión (Agustín, 8 dic 2026; el tercero,
// la hora de salida y los resultados, cambiado el mismo día)
const MOTIVOS = ['torneos', 'amigos', 'salidaYResultados', 'pendiente'];

/**
 * La pantalla que explica los avisos antes de la pregunta del sistema (web
 * ADR-019). Se descarga aparte, solo cuando sale. «Continuar» lanza la
 * pregunta y va primero: es donde entra el foco. «Ahora no», Escape y tocar
 * fuera la aplazan 30 días.
 *
 * El aspecto es el de la tarjeta de Actividad (`TarjetaDeAvisos`): la campana y
 * sus mismos botones, con los colores del tema.
 *
 * @param {{ alContinuar: () => void, alAplazar: () => void }} props
 */
const DialogoDeAvisos = ({ alContinuar, alAplazar }) => {
  const { t, ready } = useTranslation('feed');
  const id = useId();
  // Sin los textos aún no se pinta: sin esto se verían las claves
  if (!ready) return null;

  const titulo = `${id}-titulo`;
  const texto = `${id}-texto`;
  return (
    <ModalShell
      isOpen
      onClose={alAplazar}
      testId="dialogo-de-avisos"
      labelledBy={titulo}
      describedBy={texto}
      // En una pantalla baja (apaisado) se desplaza y no pierde el título ni
      // los botones; si cabe, centrada como siempre (CodeRabbit)
      scrollableBackdrop
      boxClassName={CAJA_CENTRADA_SI_CABE}
    >
      <div className="flex flex-col items-center text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-realce">
          <Bell className="h-6 w-6 text-tinta" aria-hidden="true" />
        </span>
        <h2 id={titulo} className="mt-3 text-lg font-bold text-tinta">
          {t('avisos.alAbrir.titulo')}
        </h2>
      </div>
      {/* Todo lo que explica: lo lee el lector de pantalla al abrirse */}
      <div id={texto}>
        <p className="mt-4 text-sm font-medium text-tinta">
          {t('avisos.alAbrir.intro')}
        </p>
        <ul className="mt-2 space-y-2">
          {MOTIVOS.map((motivo) => (
            <li
              key={motivo}
              className="flex items-start gap-2 text-sm text-tinta"
            >
              <Check
                className="mt-0.5 h-4 w-4 shrink-0 text-tinta-suave"
                aria-hidden="true"
              />
              <span className="min-w-0">{t(`avisos.alAbrir.${motivo}`)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 flex items-start gap-2 rounded-tarjeta border border-linea bg-tarjeta p-3 text-sm text-tinta-suave">
          <Moon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0">{t('avisos.alAbrir.noche')}</span>
        </p>
      </div>
      <div className="mt-5 flex flex-col gap-2">
        <button
          type="button"
          onClick={alContinuar}
          className="w-full rounded-boton bg-contraste px-4 py-3 text-sm font-semibold text-sobre-contraste transition-opacity hover:opacity-90"
        >
          {t('avisos.alAbrir.continuar')}
        </button>
        <button
          type="button"
          onClick={alAplazar}
          className="w-full rounded-boton border border-borde px-4 py-3 text-sm font-medium text-tinta"
        >
          {t('avisos.alAbrir.ahoraNo')}
        </button>
      </div>
    </ModalShell>
  );
};

export default DialogoDeAvisos;
