'use strict';

/* Punto de entrada de la aplicación. */
(async () => {
  try {
    await Database.iniciar();
    Controlador.iniciar();
  } catch (error) {
    console.error(error);
    Vista.errorGrave(error.message || String(error));
  }
})();
