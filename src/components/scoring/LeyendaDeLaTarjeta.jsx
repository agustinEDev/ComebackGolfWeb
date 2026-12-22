import { useTranslation } from 'react-i18next';
import GolfFigure from './GolfFigure';
import { Marca, ORDEN_DE_LAS_MARCAS } from './marcasDeLaLeyenda';
import { ATENUADO, PuntoDeLaPareja, PuntosDeGolpes } from './marcasDeLaTarjeta';

// Lo que aún no vale para los puntos ni para el neto
const AUN_NO_PUNTUAN = [Marca.DESCUADRE, Marca.SIN_VALIDAR];

// Un golpe de ejemplo para cada figura, en un par 4
const GOLPE_DE_EJEMPLO = {
  [Marca.EAGLE]: 2,
  [Marca.BIRDIE]: 3,
  [Marca.BOGEY]: 5,
  [Marca.DOBLE_BOGEY]: 6,
};

/**
 * La leyenda fija de una tarjeta (Agustín, 22 dic 2026: había cinco códigos
 * visuales distintos y ninguno se explicaba en pantalla). Solo enseña lo que
 * aparece en ESA tarjeta, con el mismo dibujo que arriba, en pequeño.
 *
 * @param {string[]} props.marcas - Valores de `Marca`, en cualquier orden
 */
const LeyendaDeLaTarjeta = ({ marcas = [] }) => {
  const { t } = useTranslation('scoring');
  const presentes = ORDEN_DE_LAS_MARCAS.filter((marca) =>
    marcas.includes(marca),
  );
  if (presentes.length === 0) return null;

  const dibujo = (marca) => {
    if (marca in GOLPE_DE_EJEMPLO) {
      return (
        <span aria-hidden="true" className="inline-flex">
          <GolfFigure
            score={GOLPE_DE_EJEMPLO[marca]}
            par={4}
            tamano="pequena"
          />
        </span>
      );
    }
    if (marca === Marca.GOLPE_RECIBIDO || marca === Marca.GOLPE_CEDIDO) {
      return (
        <span aria-hidden="true" className="inline-flex w-3 justify-center">
          <PuntosDeGolpes
            golpes={marca === Marca.GOLPE_RECIBIDO ? 1 : -1}
            testId="muestra-de-golpes"
          />
        </span>
      );
    }
    if (marca === Marca.PAREJA) return <PuntoDeLaPareja />;
    if (marca === Marca.DESCUADRE) {
      return (
        <span
          aria-hidden="true"
          className="rounded bg-error-suave px-1 text-[10px] font-semibold text-error"
        >
          5/6
        </span>
      );
    }
    return (
      <span
        aria-hidden="true"
        className={`text-[10px] font-bold text-tinta ${ATENUADO}`}
      >
        5
      </span>
    );
  };

  const texto = (marca) =>
    marca in GOLPE_DE_EJEMPLO
      ? t(`figures.${marca}`)
      : t(`scorecard.legend.${marca}`);

  return (
    <ul
      data-testid="leyenda-de-la-tarjeta"
      aria-label={t('scorecard.legend.title')}
      // Translúcida, como el resto de la tarjeta (26 nov 2026)
      className="flex flex-wrap items-center gap-x-3 gap-y-1.5 bg-fondo/65 px-3 py-2 text-[11px] text-tinta-suave"
    >
      {presentes.map((marca) => (
        <li
          key={marca}
          data-marca={marca}
          className="inline-flex items-center gap-1.5"
        >
          {dibujo(marca)}
          {texto(marca)}
        </li>
      ))}
      {/* Lo atenuado y lo rojo se suman en «Golpes», pero no puntúan todavía:
          en su línea, para que no se confunda con una marca más */}
      {presentes.some((marca) => AUN_NO_PUNTUAN.includes(marca)) && (
        <li data-marca="nota" className="basis-full">
          {t('scorecard.legend.notCountedYet')}
        </li>
      )}
    </ul>
  );
};

export default LeyendaDeLaTarjeta;
