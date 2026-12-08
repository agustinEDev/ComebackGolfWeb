import { useTranslation } from 'react-i18next';

/**
 * «Tu vuelta» (Agustín, 8 dic 2026, opción B): grande, el número de la partida
 * —su hándicap de juego con el allowance, el mismo de la anotación y el
 * historial—; debajo, más pequeña y solo si sale distinta, la cifra con su
 * hándicap de juego entero. La usan la clasificación de la partida rápida y la
 * tarjeta propia de un torneo.
 *
 * @param {{ valor: ?string, conHandicapEntero?: ?string, testId: string, className?: string }} props
 */
const LineaDeTuVuelta = ({
  valor,
  conHandicapEntero = null,
  testId,
  className = '',
}) => {
  // En `common`, que se carga al arrancar: la partida compartida y la anotación
  // rápida no cargan `scoring` (revisión del 8 dic 2026)
  const { t } = useTranslation('common');
  if (!valor) return null;
  return (
    <div className={`text-center ${className}`}>
      <p className="text-base text-tinta-suave" data-testid={testId}>
        {t('tuVuelta.titulo')}{' '}
        <span className="font-bold text-tinta">{valor}</span>
      </p>
      {conHandicapEntero && (
        <p
          className="mt-0.5 text-xs text-tinta-suave"
          data-testid={`${testId}-full`}
        >
          {t('tuVuelta.conHandicapEntero', { value: conHandicapEntero })}
        </p>
      )}
    </div>
  );
};

export default LineaDeTuVuelta;
