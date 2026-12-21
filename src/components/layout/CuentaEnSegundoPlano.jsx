import { usePreferenciasDeLaCuenta } from '../../hooks/usePreferenciasDeLaCuenta';
import { useNumeroDelIcono } from '../../hooks/useNumeroDelIcono';
import { useTokenAlAbrir } from '../../hooks/useAvisosDelMovil';
import { useRefrescoDelHandicapAlAbrir } from '../../hooks/useRefrescoDelHandicapAlAbrir';
import PreguntaDeAvisosAlAbrir from './PreguntaDeAvisosAlAbrir';

/**
 * Lo que corre por detrás mientras hay sesión (web ADR-018): el idioma y la
 * zona de la cuenta, el número del icono de la app, el token de los avisos al
 * abrirla y el refresco del hándicap al entrar y al abrir. Y la pantalla que
 * pregunta por los avisos al abrir (ADR-019), que solo se pinta cuando sale.
 * Lo monta `MontajeDeLaCuenta`, diferido, con sesión
 * y los Términos aceptados, sin depender de la ruta.
 */
const CuentaEnSegundoPlano = () => {
  usePreferenciasDeLaCuenta();
  useNumeroDelIcono();
  useTokenAlAbrir();
  useRefrescoDelHandicapAlAbrir();
  return <PreguntaDeAvisosAlAbrir />;
};

export default CuentaEnSegundoPlano;
