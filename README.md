# Gestor Financiero 2.23

Aplicación de finanzas personales en español. Descarga [index.html](./index.html) y ábrelo en tu navegador. Puedes explorar la demostración con datos ficticios.

## Novedades de la 2.23

En **Ajustes → Seguridad y cifrado** puedes elegir un minuto de inactividad o activar el bloqueo al pasar a segundo plano. Se mantiene tu preferencia anterior y, en una instalación nueva, el tiempo inicial es de diez minutos. El bloqueo en segundo plano está desactivado inicialmente. Depende de que el navegador comunique el cambio de visibilidad. Algunos selectores de archivo pueden activar el bloqueo. Guarda los formularios antes de salir.

Para cambiar la contraseña, introduce la actual y escribe dos veces la nueva. Las instantáneas y archivos descargados anteriormente conservan sus contraseñas originales. Si usas un archivo sin vincular, descarga la versión nueva tras el cambio. La interfaz también solicita la contraseña para exportar JSON o CSV sin cifrar, vaciar la bóveda o borrar el historial de copias.

En **Mi bóveda → Copias y papelera**, pulsa **Crear copia verificada**. El gestor cifra una instantánea y comprueba en memoria que puede volver a abrirla. Después pulsa **Descargar copia verificada** y comprueba el archivo descargado mediante **Verificar archivo .vault**. Puedes descargar una copia anterior desde la vista previa sin restaurarla. La comparación incluye cambios en reglas, cuentas asignadas, conciliaciones, estados pendientes, justificantes, etiquetas y vínculos de suscripciones.

Mantén una copia externa y conserva la contraseña que le corresponde. La verificación requiere conocerla y no permite recuperar una contraseña olvidada.

## Novedades de la 2.22

Abre **Movimientos → Filtros + → Automatizaciones**.

- **Reglas** permite elegir la categoría según el concepto, la cuenta y los importes mínimo y máximo incluidos. El tipo depende de la categoría. Puedes editar o pausar cada regla. Al escribir, tu elección manual prevalece. En los extractos se respeta la categoría del banco si se reconoce. Las coincidencias se buscan sobre el texto original antes de renombrarlo.
- **Reclasificar** revisa toda la bóveda sin limitarse a los filtros actuales. Selecciona solo los cambios que quieras aceptar. La lista muestra 50 filas por página y conserva la selección entre páginas. Se omiten conciliados, préstamos, recurrentes y cargos de suscripciones vinculados.
- **Programar** crea un ingreso o gasto local una vez o en una serie semanal, mensual o anual de hasta 36 fechas. El día 31 se adapta a los meses cortos y se recupera cuando es posible. Se omiten coincidencias de fecha, cuenta, tipo y concepto incluso si varía el importe. Revisa las fechas antes de confirmar.

Por defecto, las operaciones programadas quedan pendientes al vencer. Si desmarcas la confirmación manual, se incluirán en el saldo desde la fecha indicada. Se crean todas las filas al aceptar, sin tareas en segundo plano ni instrucciones al banco. Puedes editar las filas desde Movimientos o deshacer el lote durante la sesión.

Las reglas clásicas siguen disponibles. Usa la versión 2.22 o posterior para gestionar las avanzadas. Conserva una copia de tu bóveda antes de actualizar.

## Novedades de la 2.21

En **Inicio → Asistente** puedes consultar el posible primer día con saldo conjunto negativo y el cierre estimado del mes actual. La lista agrupa vencidos hoy y suma los cobros y pagos previstos por fecha. El cierre incluye además el gasto variable estimado. Revisa cada cuenta por separado si esperas cargos importantes.

El asistente compara el gasto variable confirmado de cada categoría con la mediana de los meses válidos de los seis anteriores. Para el mes en curso usa el mismo día de corte. Requiere gasto en tres meses comparables como mínimo y muestra las tres mayores subidas de al menos 20 € y un 30 % sobre una mediana positiva. Puedes desplegar el detalle.

El simulador agrupa compras por categoría y concepto normalizado en meses anteriores completos. Exige presencia en al menos tres meses y dos compras mensuales de media. Muestra hasta tres conceptos frecuentes. El cálculo de una compra menos al mes usa el importe mediano y supone que el patrón continúa doce meses. La decisión sobre qué gasto es prescindible es tuya.

Todo se calcula en el dispositivo mediante reglas locales. No se envían movimientos a servicios externos ni se modifica la bóveda al simular.

## Novedades de la 2.20

En Inicio puedes consultar el disponible junto a los ingresos y gastos registrados del mes. El icono del calendario abre los vencimientos. El selector de 6 meses, 12 meses o Todo actualiza el gráfico y las medias. Se añade el mes en curso al gráfico para comparar su evolución, pero queda fuera de las medias. La selección se guarda en el navegador cuando el almacenamiento está disponible.

En móvil, los controles de líneas, barras, área y medias aparecen debajo del gráfico de Inicio. Puedes seguir personalizando el orden de los bloques.

## Novedades de la 2.19

Las renovaciones pendientes se incluyen en la previsión sin descontarlas del saldo real. Deshacer y rehacer conserva la asociación del cargo con la suscripción. Se ha agilizado la consulta de historiales largos.

[Hoja de ruta](ROADMAP.md) · [Pruebas y rendimiento](AUDITORIA-2.19.md)

## Suscripciones en la 2.18

Los cargos previstos aparecen en **Movimientos → Programados** antes de vencer. Al llegar la fecha pasan a **Pendientes** y siguen ahí hasta que los registres. Pulsa **Registrar** para revisar el importe, la cuenta y la fecha. Solo los cargos confirmados afectan al saldo.

En **Suscripciones → Dar de baja**, indica el primer día sin cargo. Se detienen las renovaciones previstas a partir de esa fecha, también en gastos recurrentes vinculados. Se conservan las renovaciones anteriores sin registrar y todos los movimientos guardados. La baja en el Gestor no cancela el contrato con el proveedor.

Abre tu bóveda normalmente y conserva una copia antes de actualizar. Usa la 2.18 o posterior al editar una bóveda con bajas o cargos registrados desde Suscripciones.

## Categorías en la 2.17

En **Presupuestos → Por categoría** puedes buscar, ordenar, crear subcategorías, marcar favoritas y desactivar categorías en cualquier bóveda. En **Nuevo movimiento** puedes buscar por nombre y elegir entre favoritas y recientes. Al editar una categoría con un icono anterior, deja seleccionado **Actual** para conservarlo.

**Importar predeterminadas** permite elegir solo las opciones que faltan. Empieza sin casillas marcadas. Las cuentas de ahorro e inversión aparecen en un grupo aparte. Pulsa **Añadir** para incorporar la selección o **Cancelar** para salir sin cambios. No necesitas importar nada para usar las herramientas.

## Movimientos en la 2.16

**Realizados** se abre por defecto con los movimientos confirmados y conciliados. Solo aparecen meses con operaciones realizadas en el selector de meses concretos. **Pendientes** incluye los vencidos y los que aún requieren confirmación. **Programados** muestra los registros futuros, las cuotas hasta el final de cada préstamo, las próximas previsiones recurrentes y las renovaciones activas. Las previsiones se identifican en la lista y puedes registrarlas desde allí.

Al vencer una cuota se aplica tu ajuste de confirmación automática. Para anotar una cuota ya pagada antes de tiempo, pulsa **Anticipar** y confirma el importe. Se registra con fecha de hoy. Para deshacerlo, pulsa **Anticipada** en el calendario del préstamo. Esta anotación no ordena pagos ni recalcula intereses. Evita editar la bóveda con versiones anteriores tras registrar anticipos, ya que desconocen la fecha anticipada.

Al importar, revisa los posibles cargos de préstamo. La aplicación busca cuotas de la misma cuenta e importe con hasta tres días de diferencia y las deja sin marcar. Elige **Conciliar** junto a la cuota si se trata del mismo pago. Si el recibo llegó antes se usa la fecha del cargo. Si llegó después se conserva el vencimiento. Marca la fila como movimiento independiente solo si es un gasto distinto.

## Crear una bóveda en la 2.15

Abre **Crear nueva bóveda → Personalizar categorías** para elegir entre 8 ingresos, 26 gastos y 3 cuentas opcionales de ahorro e inversión. Por defecto se incluyen todas las opciones. Los presupuestos y los saldos iniciales empiezan a cero. Selecciona al menos un ingreso y un gasto.

En **Presupuestos → Por categoría** puedes ordenar, marcar favoritas, desactivar y recuperar categorías. Para crear una subcategoría, elige una categoría principal del mismo tipo. En un movimiento, busca por el nombre de la categoría o de su grupo. Usa Bizum y Transferencias para pagos entre personas. Entre cuentas propias, utiliza **Cuentas → Transferencia**.

El asistente de configuración inicial solo aparece al crear una bóveda. Abrir una existente no añade categorías ni cuentas.

## Pasar del ordenador al iPad o al móvil

En **Mi bóveda → Copias y papelera → Entre dispositivos**, descarga una copia cifrada en una carpeta compartida. Espera a que termine de sincronizarse y abre el archivo en el otro equipo. Antes de volver al primer dispositivo, repite el proceso en sentido inverso. La aplicación no envía datos a un servidor ni sincroniza carpetas por su cuenta.

Si hay diferencias al abrir el archivo, revisa el número de movimientos exclusivos y modificados. Una revisión mayor puede omitir cambios de otro dispositivo. Puedes descargar la copia local antes de decidir. Si eliges el archivo, la versión local anterior queda en el historial cifrado de ese navegador. Si eliges volver a la copia local, tendrás que desbloquearla. Si no se puede descifrar la copia local con la misma contraseña, no se muestran recuentos comparativos.

Al volver a una pestaña con un archivo vinculado se comprueba su contenido. También puedes pulsar **Comprobar archivo**. Si ha cambiado, descarga tus cambios con otro nombre y vuelve a abrir la versión que quieras conservar.

## Versión 2.13

El gestor sigue funcionando desde un único HTML. Puedes abrir tu archivo .vault de la 2.12 sin convertirlo. El cambio principal es interno. Se ha separado la coordinación del guardado de las funciones del navegador para facilitar futuras versiones de escritorio y móvil.

## Navegación en la 2.12

En móvil, pulsa **Añadir** en el centro de la barra inferior para registrar un movimiento. En **Más** puedes buscar y abrir el calendario. En tablet, desplázate por el menú lateral para acceder a las últimas secciones.

En **Inicio**, pulsa el mes para abrir el calendario actual. Las tarjetas de saldo, cierre y balance llevan a cuentas, previsión y medias. Despliega **Ver cifras por mes** para leer los valores de las series visibles del gráfico.

## Abrir una bóveda desde Safari en la 2.11.1

Pulsa **Abrir archivo .vault** y selecciona el documento en Archivos. Si se ofrecen varias fuentes, elige **Seleccionar archivo** o **Explorar**. El selector web permite elegir extensiones personalizadas y el gestor comprueba el contenido antes de abrir la bóveda. Safari trabaja con una copia local. Exporta un .vault para llevarte los cambios.

## Guardado y copias en la 2.11

Las ediciones rápidas se agrupan si hay una escritura pendiente compatible. La aplicación conserva hasta doce instantáneas cifradas y lee las copias anteriores. Las nuevas instantáneas compactas del navegador requieren la versión 2.11 o posterior. Para trasladar tus datos a otro equipo o abrirlos en la 2.10.2, descarga el archivo .vault desde **Mi bóveda → Copias y papelera**.

## Agrupar movimientos al importar en la 2.10.2

En **Movimientos → Importar**, revisa un extracto Excel (.xlsx), CSV o TSV. Cambiar una categoría en una fila la aplica a las demás con el mismo concepto original y tipo (ingreso o gasto). Editar el concepto renombra todas las filas coincidentes. Al confirmar se indican los movimientos guardados que también se renombrarán; puedes deshacer el lote completo.

Los nombres se recuerdan en la bóveda cifrada. Si vuelven a aparecer en otro extracto, verás el cambio propuesto en la vista previa y podrás desactivar **Aplicar nombres recordados** para ese archivo. No se admiten extractos PDF directos: exporta el extracto como CSV o Excel.

## Privacidad y accesibilidad en la 2.10.1

La vista previa de recuperación usa el tiempo de bloqueo automático de Ajustes, también antes de abrir una bóveda. Cuando caduca, tendrás que volver a introducir la contraseña. Si desactivas el bloqueo, cierra la vista previa manualmente. Los botones de edición y eliminación identifican su acción y el elemento correspondiente para lectores de pantalla.

## Verificar y restaurar en la 2.10

Desde **Recuperar copia** o **Mi bóveda → Copias y papelera**, selecciona una versión del navegador o un archivo externo y escribe la contraseña que tenía entonces. Puedes cerrar la vista previa sin cambios. Con la bóveda abierta también verás cuántos movimientos se añadirían, cambiarían o desaparecerían.

**Restaurar copia local** sustituye toda la copia activa del navegador tras archivar la anterior. El archivo externo no cambia. Vuelve a abrir la copia restaurada con su contraseña original y guarda un nuevo archivo si quieres conservarla fuera del navegador. Se mantienen hasta doce instantáneas locales. Conserva además una copia externa.

## Comparar compras y explorar datos en la 2.9

En **Financiación → Comparar compras**, elige un plazo de uso común y ajusta las dos alternativas. Los importes de partida son ejemplos. Para trasladar los datos del simulador anterior pulsa **Comparar dos compras**. El coste anual inicial pasa a otros costes anuales.

En **Informes → Explorar datos**, elige el mes de cierre y pulsa una barra, día o categoría para ver sus movimientos. El informe PDF se genera en tu dispositivo. Contiene importes y categorías sin cifrar. Guárdalo en una ubicación privada.

## Presupuestos y suscripciones en la 2.8

En **Presupuestos → Planes de gasto**, crea un plan semanal, mensual, trimestral, anual o con una fecha final. Puedes filtrar por categoría y etiqueta. La acumulación opcional suma los sobrantes positivos desde la fecha de inicio. Si faltan movimientos históricos, revisa esa fecha para evitar sobreestimar el saldo.

En **Suscripciones**, pulsa **Seguir** junto a un gasto recurrente o añade un servicio manual. Marca **Simular baja** en varios servicios para ver el ahorro conjunto. El seguimiento no crea cargos ni cancela servicios. Guarda una copia antes de actualizar. Las versiones anteriores pueden descartar los planes y servicios al guardar.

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
