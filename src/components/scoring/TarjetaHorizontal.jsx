import { useTranslation } from 'react-i18next';
import ColumnasDeLaVuelta, { CLASE_DE_LA_TABLA } from './ColumnasDeLaVuelta';
import {
  BajoLaTarjeta,
  CabeceraDeLaTarjeta,
  CasillaDelGolpe,
} from './piezasDeLaTarjeta';

// Los nombres con los que se encuentra cada cosa. Quien ya tenía los suyos
// (la partida rápida) los pasa en `idDe` y sus pruebas siguen valiendo
const ID_POR_DEFECTO = {
  par: () => 'par',
  parTotal: () => 'par-total',
  casilla: () => 'casilla-del-hoyo',
  suma: (tramo) => `suma-${tramo}`,
  hcp: () => 'hcp',
  extra: () => 'extra',
  sumaExtra: (tramo) => `suma-extra-${tramo}`,
};

// Con las casillas tocables (quien organiza corrige cada hoyo) cada columna
// necesita 44 px más su margen (52): 9 hoyos, la primera columna y las dos de
// las sumas. Más estrecha, la tarjeta se desliza por dentro
const CLASE_DE_LA_TABLA_TACTIL = 'w-full min-w-[43rem] table-fixed text-xs';

/**
 * Una tarjeta en tablet y ordenador: tumbada, como la de papel, con la ida y
 * la vuelta en dos tablas que comparten columnas (FE #938).
 *
 * La gemela de `TarjetaVertical`, con las mismas propiedades: solo dibuja, y
 * quien la usa decide qué va en cada casilla. Salió de la tabla de la partida
 * rápida para que la partida de un torneo pinte la misma (la tarjeta única,
 * 22 dic 2026). Cada dato va en su fila con su nombre —par, hándicap del hoyo,
 * golpes, puntos o neto, resultado—: antes los puntos iban apilados bajo la
 * figura y había que adivinar qué era cada cifra.
 *
 * @param {object} [props.idDe] - `{ par, parTotal, casilla, suma, hcp, extra,
 *   sumaExtra }`: los `data-testid` de cada dato, para quien necesite los suyos
 * @param {boolean} [props.casillasTactiles] - Las casillas se tocan: cada
 *   columna, con sitio para un objetivo de 44 px
 * @see TarjetaVertical para el resto de las propiedades
 */
const TarjetaHorizontal = ({
  testId,
  cabecera,
  equipo,
  esMia = false,
  hoyos,
  sumas,
  conResultado = false,
  columnaExtra,
  sumasExtra,
  marcas,
  pie,
  idDe: idDeQuienLaUsa,
  casillasTactiles = false,
}) => {
  const { t } = useTranslation('scoring');
  const idDe = { ...ID_POR_DEFECTO, ...idDeQuienLaUsa };
  const conHcp = hoyos.some((h) => h.strokeIndex != null);
  const ida = hoyos.filter((h) => h.holeNumber <= 9);
  const vuelta = hoyos.filter((h) => h.holeNumber > 9);
  const conVuelta = vuelta.length > 0;
  const parDe = (tramo) => tramo.reduce((suma, h) => suma + (h.par ?? 0), 0);

  const celdaDeSuma = 'px-2 py-1 text-center align-middle';
  const titulo =
    'px-2 py-1 text-left font-medium text-tinta-suave whitespace-nowrap';

  // `conTotal`: el último tramo acaba en TOTAL, como la tarjeta de papel; el
  // otro deja su hueco para que las columnas cuadren (FE #938)
  const tramo = (hoyosDelTramo, nombre, etiqueta, conTotal) => {
    // Con 9 hoyos no hay ida que sumar aparte: es el total
    // Con un solo tramo (9 hoyos, o solo la vuelta) su suma es el total
    const unSoloTramo = !(ida.length > 0 && conVuelta);
    const suma = unSoloTramo ? sumas.total : sumas[nombre];
    const sumaExtra = unSoloTramo ? sumasExtra?.total : sumasExtra?.[nombre];
    const hueco = <td />;
    return (
      <div data-testid="vuelta-horizontal" className="overflow-x-auto">
        <table
          className={`${casillasTactiles ? CLASE_DE_LA_TABLA_TACTIL : CLASE_DE_LA_TABLA} tabular-nums`}
        >
          {/* La primera, con sitio para «Hcp hoyo» en una línea */}
          <ColumnasDeLaVuelta hoyos={hoyosDelTramo} anchoPrimera="w-20" />
          <thead>
            <tr className="bg-tarjeta/65">
              <th className={titulo}>{t('scorecard.hole')}</th>
              {hoyosDelTramo.map((h) => (
                <th
                  key={h.holeNumber}
                  className="px-2 py-1 text-center font-medium text-tinta-suave"
                >
                  {h.holeNumber}
                </th>
              ))}
              <th className="px-2 py-1 text-center font-bold text-tinta">
                {etiqueta}
              </th>
              {conTotal ? (
                <th className="px-2 py-1 text-center font-bold text-tinta">
                  {t('scorecard.total')}
                </th>
              ) : (
                hueco
              )}
            </tr>
            <tr className="bg-tarjeta/65">
              <th scope="row" className={`${titulo} font-normal`}>
                {t('scorecard.par')}
              </th>
              {hoyosDelTramo.map((h) => (
                <th
                  key={h.holeNumber}
                  scope="col"
                  data-testid={idDe.par(h.holeNumber)}
                  className="px-2 py-1 text-center font-normal text-tinta-suave"
                >
                  {h.par}
                </th>
              ))}
              <th
                scope="col"
                className="px-2 py-1 text-center font-medium text-tinta-suave"
              >
                {parDe(hoyosDelTramo)}
              </th>
              {conTotal ? (
                <th
                  scope="col"
                  data-testid={idDe.parTotal()}
                  className="px-2 py-1 text-center font-medium text-tinta-suave"
                >
                  {parDe(hoyos)}
                </th>
              ) : (
                hueco
              )}
            </tr>
            {conHcp && (
              <tr className="bg-tarjeta/65">
                <th scope="row" className={`${titulo} font-normal`}>
                  {t('scorecard.si')}
                </th>
                {hoyosDelTramo.map((h) => (
                  <td
                    key={h.holeNumber}
                    data-testid={idDe.hcp(h.holeNumber)}
                    className="px-2 py-1 text-center text-tinta-suave"
                  >
                    {h.strokeIndex}
                  </td>
                ))}
                <td />
                {hueco}
              </tr>
            )}
          </thead>
          <tbody>
            <tr className="bg-fondo/65">
              <th scope="row" className={titulo}>
                {t('scorecard.strokes')}
              </th>
              {hoyosDelTramo.map((h) => (
                <td
                  key={h.holeNumber}
                  data-testid={idDe.casilla(h.holeNumber)}
                  data-mejor-bola={String(Boolean(h.mejorBola))}
                  className="px-1 py-1 text-center align-middle"
                >
                  <CasillaDelGolpe
                    casilla={h.casilla}
                    mejorBola={h.mejorBola}
                    textoDeLaPareja={t('scorecard.legend.countsForPair')}
                  />
                </td>
              ))}
              <td
                data-testid={idDe.suma(nombre)}
                className={`${celdaDeSuma} font-bold text-tinta`}
              >
                {suma || '-'}
              </td>
              {conTotal ? (
                <td
                  data-testid={idDe.suma('total')}
                  className={`${celdaDeSuma} font-bold text-tinta`}
                >
                  {sumas.total || '-'}
                </td>
              ) : (
                hueco
              )}
            </tr>
            {columnaExtra && (
              <tr className="border-t border-linea bg-fondo/65">
                <th scope="row" className={titulo}>
                  {columnaExtra}
                </th>
                {hoyosDelTramo.map((h) => (
                  <td
                    key={h.holeNumber}
                    data-testid={idDe.extra(h.holeNumber)}
                    className="px-1 py-1 text-center"
                  >
                    {h.extra}
                  </td>
                ))}
                <td
                  data-testid={idDe.sumaExtra(nombre)}
                  className={celdaDeSuma}
                >
                  {sumaExtra ?? '-'}
                </td>
                {conTotal ? (
                  <td
                    data-testid={idDe.sumaExtra('total')}
                    className={celdaDeSuma}
                  >
                    {sumasExtra?.total ?? '-'}
                  </td>
                ) : (
                  hueco
                )}
              </tr>
            )}
            {conResultado && (
              <tr className="border-t border-linea bg-fondo/65">
                <th scope="row" className={titulo}>
                  {t('scorecard.result')}
                </th>
                {hoyosDelTramo.map((h) => (
                  <td key={h.holeNumber} className="px-0.5 py-1 text-center">
                    <span
                      data-testid="resultado"
                      className={`block rounded-md py-0.5 text-[10.5px] font-bold ${h.resultado?.clase ?? ''}`}
                    >
                      {h.resultado?.texto ?? ''}
                    </span>
                  </td>
                ))}
                <td />
                {hueco}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div
      data-testid={testId}
      // Sin fondo en la caja: lo pone cada franja, al 65 % (26 nov 2026)
      className={`rounded-xl border overflow-hidden ${esMia ? 'border-tinta' : 'border-linea'}`}
    >
      <CabeceraDeLaTarjeta equipo={equipo} esMia={esMia}>
        {cabecera}
      </CabeceraDeLaTarjeta>
      <div className="space-y-2">
        {/* Con una barra parcial puede no haber ida: no se pinta su tabla vacía */}
        {ida.length > 0 && tramo(ida, 'ida', t('scorecard.out'), !conVuelta)}
        {conVuelta && tramo(vuelta, 'vuelta', t('scorecard.in'), true)}
      </div>
      <BajoLaTarjeta marcas={marcas} pie={pie} />
    </div>
  );
};

export default TarjetaHorizontal;
