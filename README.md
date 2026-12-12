# Gestor Financiero 2.1

Aplicación de finanzas personales en español. Descarga [index.html](./index.html) y ábrelo en tu navegador. Puedes explorar la demostración con datos ficticios.

## Tus archivos

Guarda tu archivo `.vault` fuera del repositorio. Antes de cambiar de versión, conserva una copia independiente. Si trabajas con una copia del navegador, guarda un archivo actualizado para llevar tus cambios a otro dispositivo. Nunca publiques exportaciones de tus movimientos ni contraseñas.

## Versiones

Consulta el [historial de cambios y las huellas SHA-256](./CHANGELOG.md). Cada versión conserva su propio `index.html` en el historial Git.


## Desarrollo

El [manual de desarrollo](./fuentes/README.md) explica los módulos, el formato y las pruebas. Con Node.js 22 o posterior, ejecuta desde la raíz del proyecto los siguientes comandos.

```sh
cd fuentes
node pruebas.cjs
node compilar.cjs
```

El HTML generado en esa carpeta reproduce el `index.html` de la raíz. Tras modificar las fuentes, vuelve a compilar y copia el HTML generado a la raíz con el nombre `index.html`.
