// Configuración de producción (ng build / app Android).
// Cambia apiUrl por la dirección pública del backend antes de compilar
// (desde un teléfono, "localhost" apunta al propio teléfono, no al servidor).
export const environment = {
  production: true,
  /** URL base del backend NestJS (sin "/" al final). */
  apiUrl: 'http://localhost:3000',
};
