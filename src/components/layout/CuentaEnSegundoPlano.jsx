import { usePreferenciasDeLaCuenta } from '../../hooks/usePreferenciasDeLaCuenta';
import { useNumeroDelIcono } from '../../hooks/useNumeroDelIcono';
import { useTokenAlAbrir } from '../../hooks/useAvisosDelMovil';

/**
 * Lo que corre por detrás mientras hay sesión (web ADR-018): el idioma y la
 * zona de la cuenta, el número del icono de la app y el token de los avisos al
 * abrirla. Lo monta `MontajeDeLaCuenta`, diferido, con sesión y los Términos
 * aceptados, sin depender de la ruta. No pinta nada.
 */
const CuentaEnSegundoPlano = () => {
  usePreferenciasDeLaCuenta();
  useNumeroDelIcono();
  useTokenAlAbrir();
  return null;
};

export default CuentaEnSegundoPlano;
