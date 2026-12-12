# Gestor Financiero 2.7

Aplicación de finanzas personales en español. Descarga [index.html](./index.html) y ábrelo en tu navegador. Puedes explorar la demostración con datos ficticios.

## Previsión y salud en la 2.7

Abre **Análisis → Previsión y salud**. Elige 3, 6, 12 o 24 meses y pulsa **Simular** para variar los gastos, añadir un ingreso mensual o probar un imprevisto. Los cálculos dependen de los movimientos registrados y de las recurrencias. No modifican tus cuentas.

En **Salud financiera → Mis objetivos** puedes editar las referencias de ahorro, gastos fijos, cuotas, reserva y alertas. Se guardan en el archivo cifrado. Si vuelves a guardar con una versión anterior puedes perder estas preferencias.

## Tus archivos

Guarda tu archivo `.vault` fuera del repositorio. Antes de cambiar de versión, conserva una copia independiente. Si trabajas con una copia del navegador, guarda un archivo actualizado para llevar tus cambios a otro dispositivo. Nunca publiques exportaciones de tus movimientos ni contraseñas.

## Importar extractos en la 2.6

Abre **Movimientos → Importar**. Elige un archivo CSV, TSV o Excel .xlsx y verifica la cuenta, el formato de los importes y las columnas. Revisa los totales, las categorías y las posibles repeticiones antes de confirmar. Puedes deshacer el lote durante la sesión.

Usa un archivo en euros de una sola cuenta. Se admiten hasta 8 MB y 10.000 movimientos. Para .xls antiguos, exporta primero a CSV. Consulta la [guía del asistente](./fuentes/README.md#versión-26) antes de importar datos reales.

## Novedades de la 2.5

En **Movimientos**, abre el menú de cada fila o selecciona varias para editarlas. En **Filtros +** encontrarás las reglas locales y los favoritos. Personaliza el panel en **Ajustes**. Usa Ctrl o Cmd + K para buscar.

La 2.5 abre bóvedas anteriores. Guarda una copia antes de actualizar y evita editar los archivos nuevos con versiones antiguas, que pueden descartar etiquetas, justificantes, conciliaciones, filtros y reglas.

Consulta los diez puntos de la [hoja de ruta](./ROADMAP.md).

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
