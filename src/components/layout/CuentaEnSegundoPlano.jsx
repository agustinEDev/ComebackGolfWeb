import { usePreferenciasDeLaCuenta } from '../../hooks/usePreferenciasDeLaCuenta';
import { useNumeroDelIcono } from '../../hooks/useNumeroDelIcono';
import { useTokenAlAbrir } from '../../hooks/useAvisosDelMovil';
import PreguntaDeAvisosAlAbrir from './PreguntaDeAvisosAlAbrir';

/**
 * Lo que corre por detrás mientras hay sesión (web ADR-018): el idioma y la
 * zona de la cuenta, el número del icono de la app y el token de los avisos al
 * abrirla. Y la pantalla que pregunta por los avisos al abrir (ADR-019), que
 * solo se pinta cuando sale. Lo monta `MontajeDeLaCuenta`, diferido, con sesión
 * y los Términos aceptados, sin depender de la ruta.
 */
const CuentaEnSegundoPlano = () => {
  usePreferenciasDeLaCuenta();
  useNumeroDelIcono();
  useTokenAlAbrir();
  return <PreguntaDeAvisosAlAbrir />;
};

export default CuentaEnSegundoPlano;
