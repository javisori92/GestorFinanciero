# Gestor Financiero 2.23

SecurityUI.js valida la contraseña frente a la clave activa mediante un reto efímero. Comprueba los flujos de sesión, cambio de contraseña y copia verificada con `node seguridad.cjs` y `WEBKIT=1 node seguridad.cjs`. La prueba `node recuperar.cjs` comprueba la descarga de una versión anterior sin restaurarla.

El motor Automation.js comparte criterios entre el formulario, la importación y la reclasificación. AutomationUI.js gestiona las vistas previas. Las reglas avanzadas se guardan como cadenas con prefijo `v222:` en `plus.rules`. Se mantienen las reglas de dos líneas anteriores. Comprueba el flujo con `node reglas.cjs` tras compilar.

## Movimientos en la 2.16

`MovementViews` separa los estados antes de construir el selector de meses. Las previsiones recurrentes usan el horizonte de 95 días del motor existente y las suscripciones muestran la próxima renovación. `plus.early216` asocia el identificador de cuota con la fecha del anticipo. El vencimiento se calcula desde el contrato y el resto de cuotas conserva su fecha.

Ejecuta `node cuotas.cjs` y `WEBKIT=1 node cuotas.cjs` para comprobar 14 cuotas futuras, confirmación, anticipo, reapertura, conciliación de extracto, deshacer y previsiones.

## Catálogo en la 2.17

Solo el flujo de creación instala el catálogo inicial. La preferencia `plus.catalog215` conserva la ordenación. Si falta, se usa el orden manual sin escribir la preferencia al abrir. Los controles funcionan con cualquier bóveda. La importación voluntaria comprueba el identificador y el nombre normalizado por tipo antes de añadir la selección. Las subcategorías usan una referencia a la categoría principal. Las reservas se representan como cuentas de ahorro o inversión. Evita editar una bóveda nueva con versiones previas, que desconocen estas preferencias.

Ejecuta `node catalogo.cjs` o `WEBKIT=1 node catalogo.cjs` para comprobar una bóveda sin marca y el flujo de creación, personalización y reapertura de una nueva.

## Comparación entre dispositivos en la 2.14

`VaultReview` compara bóvedas normalizadas tras validar la contraseña. Usa el identificador de bóveda, los identificadores de movimiento y sus campos, además del resto de datos salvo el nombre del archivo y el mes seleccionado. Comprueba el archivo vinculado por huella y descarta lecturas obsoletas si cambia la sesión o la cola de escritura.

Ejecuta `node dispositivos.cjs` y `WEBKIT=1 node dispositivos.cjs` con Playwright. La prueba usa datos ficticios.

## Adaptadores de almacenamiento en la 2.13

El HTML carga `src/Sync.js` y después `src/BrowserPlatform.js`. Este último crea la clase compartida mediante `createSync(io)` y reúne permisos, selectores, descargas y transacciones de IndexedDB. El historial y los recientes siguen utilizando almacenes web. El núcleo de sincronización usa Web Crypto y TextEncoder, sin DOM.

Para implementar otro destino, pasa a `createSync` un adaptador con estas operaciones.

- `get(key)` y `set(key, value)` son síncronas. La primera devuelve null si no hay valor y la segunda indica el éxito con un booleano.
- `read(key)`, `put(key, value)` y `remove(key)` trabajan con promesas para las copias grandes.
- `exclusive(task)` devuelve la promesa de la operación y serializa las escrituras. En navegador se utiliza Web Locks cuando está disponible.
- `file(handle)` proporciona un objeto con text(). `begin(handle)` abre una escritura provisional con write, close y abort. El contenido debe permanecer sin cambios hasta close.

Ejecuta `node --test plataforma.cjs` para comprobar el contrato sin navegador. El adaptador de `memoria.cjs` es volátil y solo se usa en Node para pruebas. No se incluye en el HTML.

## Interfaz adaptable

Tras compilar, ejecuta `node adaptacion.cjs` en Chromium y `WEBKIT=1 node adaptacion.cjs` en WebKit con Playwright instalado. La prueba recorre siete tamaños de ventana con la demo. Incluye la navegación, el detalle de los gráficos, el formulario de movimientos y la comparación en dos columnas.

## Preparar el HTML

Abre una terminal en la carpeta descomprimida. Con Node.js 22 o posterior, ejecuta estos comandos. Se ha probado con Node.js 24.

```sh
node pruebas.cjs
node compilar.cjs
```

El segundo comando genera Gestor_Financiero_2.23.html junto a la plantilla. Puedes abrir el HTML generado sin Node.js ni conexión. El proyecto incluye las dependencias necesarias. Edita los archivos de src y plantilla.html antes de volver a compilar.

## Organización

- Money.js centraliza operaciones decimales, financiación, promedios y funciones de importes. Los empates se redondean alejándose de cero. El balance medio se calcula a partir de las diferencias acumuladas antes de redondear.
- LedgerEngine.js indexa movimientos confirmados por mes y por cuenta. Después de editar datos, renderAll reconstruye el índice. Si modificas datos fuera de la interfaz, llama a ledgerEngine.clear() antes de consultar el saldo.
- ForecastEngine.js gestiona previsiones, recurrencias y capacidad financiera. LoanEngine.js administra cuotas y liquidaciones. CreditEngine.js evalúa ofertas.
- VaultStore.js controla validación y cola de escritura. CryptoVaultEngine.js implementa el cifrado. Versions.js conserva el historial local mediante IndexedDB. Ledger.js valida los campos adicionales.
- FinanceApp.js coordina los módulos y la interfaz. Algunos servicios siguen recibiendo el contexto de la aplicación para fechas, mensajes, almacenamiento y acceso a los demás módulos.
- plantilla.html contiene el diseño y los recursos visuales. vendor incluye decimal.js y su licencia.

## Archivo de intercambio

El archivo .vault es JSON UTF-8 cifrado. El contenedor conserva version 2, kdf, iterations, salt, iv y ciphertext. Los tres últimos campos son listas de bytes. Se usa PBKDF2-HMAC-SHA-256 con una contraseña UTF-8, sal de 16 bytes y 600 000 iteraciones para nuevas escrituras. La lectura admite también 100 000 iteraciones para formatos anteriores sin iterations. El cifrado AES-256-GCM usa un IV aleatorio de 12 bytes por escritura y una etiqueta de 16 bytes al final del texto cifrado, sin AAD.

Las transacciones y préstamos del modelo original expresan importes en euros. Las reservas, saldos iniciales, transferencias y valoraciones de plus se expresan en céntimos enteros. Los porcentajes se guardan en sus unidades originales. La papelera conserva las transacciones en euros. Mantén separados el número de versión de la aplicación y el del formato de archivo.

## Comprobaciones y límites

Las pruebas de Node.js utilizan exclusivamente datos ficticios. Cubren importes, medias, intereses, cuotas, transferencias, exclusión de movimientos pendientes y cifrado. Las comprobaciones de interfaz y de intercambio con la versión anterior se hicieron aparte en Chromium. Para probar en otro dispositivo, utiliza una copia externa de la bóveda y conserva el original. Los archivos vinculan el contenido de una sola bóveda. Las copias históricas de IndexedDB permanecen en el navegador de origen.

Los simuladores usan periodos regulares y redondeo por cuota. El coste real puede diferir si la entidad aplica otro calendario o regla de redondeo. La aplicación sigue siendo web. Una futura aplicación de escritorio deberá integrar el acceso a archivos y el almacenamiento de cada sistema.
## Cambios de la versión 2.2

- FinanceCore reúne las consultas, las fechas y los motores financieros sin depender del DOM. Se puede cargar con Node mediante nucleo.cjs. FinanceApp hereda ese núcleo y lo conecta con la interfaz y el guardado.
- El sobre criptográfico sigue en la versión 2. El contenido tiene schemaVersion 3. Schema.migrate identifica archivos sin metadatos de esquema, prepara las estructuras ausentes y rechaza versiones posteriores desconocidas. La importación se hace en memoria. Vincular un archivo permite escribir en él al realizar un cambio. Guarda una copia independiente antes de migrar. Guardar de nuevo con 2.1 puede descartar audit, revision y schemaVersion.
- Journal guarda los datos de las últimas 250 operaciones financieras dentro del contenido cifrado. El historial conserva referencias descriptivas e importes incluso después de vaciar la papelera. No constituye un registro inmutable. El JSON sin cifrar incluye el historial. Las contraseñas y notas completas quedan fuera de los detalles de auditoría.
- Deshacer y rehacer conservan hasta 50 operaciones en memoria. Los atajos son Ctrl o Cmd con Z y Mayús Z. En cuadros de texto prevalece la edición del texto. No se revierten los cambios de contraseña, el borrado definitivo, el vaciado de la bóveda o los cambios de archivo.
- Sync comprueba la copia local y el hash SHA-256 del archivo vinculado antes de escribir. Usa Web Locks donde está disponible. Con un conflicto, descarga tu copia, cierra la bóveda y elige qué archivo abrir. No hay fusión automática ni sincronización en red. No se detectan ediciones remotas que todavía no hayan llegado al archivo local. La comprobación de archivos no sustituye a un bloqueo transaccional entre equipos.
- Si la cadena cifrada supera dos millones de caracteres o no cabe en localStorage, se guarda en IndexedDB y se conserva una referencia local. El historial de versiones es independiente. El almacenamiento depende de los límites del navegador. La copia descargada es la vía para trasladar datos a otro equipo.
- Integridad verifica identificadores, fechas, importes, cuentas, transferencias y coherencia de los saldos. Los avisos de clasificación o diferencias de cuotas requieren revisión. Los fallos estructurales impiden la escritura.

## Pruebas opcionales de navegador

Las 34 pruebas de pruebas.cjs no requieren instalar paquetes. Para graficos.cjs, acceso.cjs, sesiones.cjs y rendimiento.cjs se necesita Playwright con Chromium. Si ya hay un Chromium instalado, se puede indicar su ejecutable con la variable CHROME. Genera el HTML con compilar.cjs antes de ejecutarlas.

```sh
node acceso.cjs
node graficos.cjs
node sesiones.cjs
node rendimiento.cjs
```

sesiones.cjs usa pestañas independientes del mismo contexto de Chromium. Las escrituras del archivo externo se simulan con un objeto en memoria. No hace falta ninguna bóveda personal.

resultados.txt contiene una ejecución de rendimiento.cjs en milisegundos. Para cada tamaño se crean 60 meses de movimientos manuales deterministas, sin préstamos ni recurrencias. index mide la reconstrucción del índice y saldo. reports mide tres medias con el índice ya creado. validation comprueba la integridad. home y list miden la actualización síncrona de la interfaz y su distribución, sin esperar al repintado. Se usa la mediana de tres pasadas. list muestra la primera página de 100 registros. encrypt mide una serialización y cifrado con clave ya derivada, sin escritura en disco. mb es el tamaño del texto cifrado en MB decimales. Estos tiempos dependen del equipo y de los datos. No representan la apertura o el guardado completo.

## Novedades de la versión 2.3

Access.js gestiona la bienvenida, las contraseñas y los archivos recientes opcionales. Shell.js organiza las vistas, el menú de archivo y el bloqueo. Edita interfaz.css para ajustar la apariencia. Ejecuta node acceso.cjs tras compilar para probar el acceso con Playwright.

Bloquear mantiene una copia cifrada en memoria para reanudar la sesión. Cerrar vuelve a la bienvenida y conserva la copia local. Si el navegador no permite vincular archivos, guarda un archivo actualizado antes de trasladarte a otro equipo. La copia local puede desaparecer si borras los datos del navegador.

## Versión 2.4

En Movimientos, «Agrupar por día» reúne los movimientos de cada fecha en la página actual. La búsqueda, la selección de cuenta y los demás filtros se conservan al agrupar. La exportación sigue trabajando con movimientos individuales.

En Informes → Medias y tendencias puedes seleccionar 3, 6 o 12 meses, todo el historial o un intervalo personalizado. Por defecto verás los meses completos del periodo y el mes en curso como referencia visual, marcado con un asterisco. El intervalo personalizado respeta los dos límites elegidos. Puedes incluir expresamente el mes actual en el cálculo. En Comparativas y Por categoría el periodo termina en el mes seleccionado, salvo que indiques otras fechas con Personalizado.

Trends.js dibuja los gráficos temporales de líneas, barras y áreas. La leyenda permite ocultar series mientras quede una visible. Los importes junto a la leyenda corresponden a las medias. Los gráficos circulares y las barras horizontales comparan categorías y admiten ampliación. El tipo de gráfico, las series visibles, la media, los periodos predefinidos y la agrupación se recuerdan en el navegador. Los intervalos personalizados y la inclusión del mes actual se mantienen durante la sesión. El formato .vault se conserva.

La media del periodo se calcula con meses válidos de la selección. Los meses sin movimientos se excluyen a menos que los marques como revisados. En categorías, el cálculo empieza a partir del primer gasto de la categoría. El patrimonio utiliza las valoraciones mensuales registradas. La tasa de ahorro omite meses sin ingresos y promedia los porcentajes de cada mes válido.

La media móvil utiliza ventanas completas de 3, 6 o 12 meses consecutivos y puede necesitar meses anteriores al inicio de la vista. Una ventana con datos ausentes o excluidos no produce un punto. La leyenda muestra la última media móvil disponible. Las preferencias de los gráficos no alteran las tarjetas de promedios del periodo.

## Versión 2.5

Ejecuta también `node movimientos.cjs` con Playwright y Chromium después de compilar. El módulo Workspace.js integra las herramientas de movimientos y personalización.

En Movimientos, pulsa los puntos suspensivos de una fila manual para duplicar, conciliar, dividir un gasto puntual en dos o gestionar el justificante. La división conserva el total y mantiene el justificante en la primera parte. Se puede deshacer de una vez. La selección múltiple se limita a los movimientos manuales de la página visible y se limpia al volver a dibujar la lista. Las cuotas se gestionan desde Financiación. El CSV sin cifrar utiliza los resultados filtrados de todas las páginas y no incluye los archivos adjuntos.

En Filtros + puedes guardar combinaciones y crear reglas por texto del concepto. Si varias coinciden al escribir un movimiento, se propone la más específica del mismo tipo. Puedes corregirla. Los posibles duplicados coinciden en cuenta, fecha, tipo, importe y concepto normalizado. Ninguno se elimina automáticamente.

Los campos plus.tags, plus.checked, plus.receipts, plus.favorites y plus.rules se guardan en la bóveda cifrada. Solo se admite un justificante PDF, JPEG o PNG por movimiento, hasta 1 MB individual y aproximadamente 4,5 MB en conjunto antes de codificar. Los adjuntos pueden agotar el espacio disponible del navegador. La descarga del justificante queda sin cifrar. Las copias anteriores pueden conservar elementos eliminados.

Conserva una copia al migrar. Guardar desde versiones anteriores a la 2.5 puede eliminar estos campos nuevos. Las preferencias de presentación se guardan en el navegador. El botón del ojo solo oculta la vista. Bloquea la bóveda cuando te ausentes.

## Versión 2.6

Ejecuta `node importacion.cjs` y `node lotes.cjs` tras compilar, con Playwright y Chromium. El segundo genera 10.000 movimientos ficticios en un contexto aislado y comprueba el saldo y el deshacer. Statement.js procesa CSV, TSV y libros .xlsx. ImportUI.js se encarga de la asignación de columnas, el cotejo, la revisión y el registro en un único lote.

### Cómo importar

1. En Movimientos, pulsa Importar y abre un archivo de una sola cuenta en euros. Comprueba la cuenta de destino. El gestor no se conecta al banco.
2. Elige la hoja o el separador. Indica la fila en la que empieza la tabla y si contiene encabezados. Se muestran hasta 61 filas iniciales no vacías para elegir el comienzo.
3. Verifica fecha, concepto e importe. Para importes sin signo puedes asignar el tipo. Para debe y haber, utiliza la opción de cargos y abonos separados. Las fechas ISO se interpretan directamente. Para otras fechas numéricas, comprueba el orden del mes y el día.
4. Revisa los totales y el signo de las operaciones. Un separador único seguido de tres cifras exige indicar explícitamente el formato decimal. En caso de error, vuelve a la asignación o corrige el archivo y ábrelo de nuevo.
5. La categoría de origen tiene prioridad si coincide con una categoría del mismo tipo. Después se aplica la regla local más específica. Puedes cambiar cualquier propuesta. La categoría Sin clasificar solo se crea al confirmar si se necesita.
6. Los posibles duplicados se dejan sin marcar y las filas erróneas quedan excluidas. El cotejo compara cuenta, fecha, concepto normalizado, tipo e importe. Una operación con distinta fecha o concepto puede pasar inadvertida. Revisa especialmente transferencias internas, cuotas, pagos pendientes y compras idénticas. El asistente crea movimientos independientes, sin vincularlos a préstamos ni crear transferencias.
7. Si lo deseas, marca como conciliados los movimientos hasta hoy. Confirma la selección de todas las páginas. El historial registra la importación como una sola acción. Puedes deshacerla durante la sesión. Exporta una copia actualizada si el navegador no permite la escritura directa.

### Compatibilidad

Máximo de 8 MB de entrada, 10.000 movimientos por lote y 128 columnas. Se admiten CSV y TSV de texto con coma, punto y coma, tabulador o barra vertical. Se reconoce UTF-8 y se recurre a Windows-1252 si falla la decodificación. También se admite UTF-16 con marca de orden de bytes.

Los libros .xlsx deben estar sin contraseña. La lectura utiliza DOMParser y DecompressionStream del navegador, con límites de tamaño descomprimido y comprobación CRC. Las fórmulas en columnas asignadas no se evalúan y la fila se excluye. Si tienes un archivo .xls antiguo, un libro protegido o fórmulas, exporta una copia de valores en CSV. No hay conversión de divisas. En ausencia de columna de moneda se presuponen euros.

## Versión 2.7

La previsión arranca en el cierre estimado de Inicio. Agrupa las recurrencias por concepto normalizado, cuenta, categoría, tipo y frecuencia. Prolonga las mensuales detectadas en los últimos 12 meses y las anuales en los últimos 24. Los registros explícitos del mes sustituyen a la estimación de la misma serie. Revisa las series canceladas o renombradas, que podrían seguir proyectándose.

El gasto variable se estima con los meses válidos de los seis anteriores. Los gastos puntuales ya previstos reducen esa estimación hasta cero. El margen solo afecta al resto. Los ingresos puntuales no se repiten. Los saldos históricos se reconstruyen con los movimientos confirmados. La autonomía histórica usa saldo bruto porque no hay un archivo de reservas mensuales. La actual descuenta las reservas.

Las alertas comparan cada categoría hasta el día actual con el mismo tramo de al menos tres meses válidos de los seis anteriores, sin préstamos. Los límites son ejemplos configurables. Los cambios en plus.targets se guardan en la bóveda y admiten deshacer. Los escenarios son temporales.

Ejecuta node prevision.cjs para probar los cálculos y node salud.cjs con Playwright y Chromium para comprobar la interfaz tras compilar.

## Versión 2.8

Los planes y servicios se guardan en plus.plans y plus.services con importes en céntimos. Los planes usan fechas inclusivas y gastos confirmados. La acumulación arrastra solo el saldo positivo desde el primer periodo, incluidos los periodos sin movimientos. En meses cortos se ajusta el día al último disponible. El ritmo se mide hasta hoy y el límite diario empieza mañana. Los planes pueden solaparse y se evalúan por separado.

Los servicios vinculados agrupan gastos recurrentes confirmados por concepto normalizado, cuenta, categoría y frecuencia. Se compara el último precio con el anterior. Un cambio de concepto o cuenta puede separar la serie. Las renovaciones son estimaciones. Archivar no modifica la previsión ni los movimientos.

Ejecuta node planificacion.cjs para probar los cálculos y node planes.cjs tras compilar para probar la interfaz con Playwright y Chromium.

## Versión 2.9

Decision.cost recibe importes en céntimos y un periodo de uso en meses. El coste neto incluye gastos iniciales, depreciación, intereses devengados y uso proporcional. Se supone venta al final del periodo y cancelación sin penalización. La cuota ordinaria puede diferir de la última. Las simulaciones son temporales.

Decision.report incluye los movimientos confirmados. Compara los doce meses hasta el cierre seleccionado con sus equivalentes del año anterior. Para el mes en curso aplica el mismo límite de día a ambos años. El PDF se genera localmente con páginas A4 rasterizadas y sin cifrar. El PDF incluye las tres magnitudes y representa los gastos con barras.

Ejecuta node decisiones.cjs y, después de compilar, node explorar.cjs con Playwright y Chromium.

## Versión 2.10

Recovery.inspect descifra en memoria, recorre los pasos de Schema, normaliza mediante VaultReader y aplica Integrity.check. Una versión futura o un fallo estructural detienen el proceso. Las advertencias de referencias se muestran para revisión. La comparación de movimientos emplea identificadores y campos del registro. Las cuentas, etiquetas y justificantes se sustituyen con la bóveda completa.

Las instantáneas nuevas incluyen una huella SHA-256 del texto cifrado en IndexedDB. La huella se guarda junto a la copia, por lo que no demuestra su procedencia. La autenticación del cifrado se comprueba también en las copias anteriores. El diálogo de restauración protege la versión activa mediante archivo y relectura, comprueba los conflictos antes de guardar y mantiene el contenido cifrado original. Las migraciones se materializan en el siguiente guardado.

Pruebas locales con Node.js 24 desde fuentes

```sh
node compilar.cjs
cmp Gestor_Financiero_2.23.html ../index.html
node --test automatizaciones.cjs asistente.cjs pruebas.cjs prevision.cjs planificacion.cjs decisiones.cjs migraciones.cjs
CHROME=/ruta/a/chromium node recuperar.cjs
```

La última prueba requiere Playwright. El flujo de GitHub Actions ejecuta también las pruebas de navegación e importación con datos ficticios. El trabajo no requiere archivos personales ni credenciales de bóveda.

## Versión 2.10.1

El control de inactividad se aplica al diálogo de recuperación desde la pantalla de acceso y desde la bóveda. Se comprueba antes de renovar la actividad, al volver a la pestaña y al completar la verificación. Si ya hay una escritura confirmada en curso, se oculta el resumen y se deja terminar la operación.

Tras compilar, ejecuta recuperar.cjs y graficos.cjs con Playwright. Las pruebas simulan la inactividad y revisan los nombres accesibles y el foco de los botones en cuatro tamaños de pantalla.

## Versión 2.10.2

La vista previa aplica categorías por concepto original completo y tipo, y permite renombrar por concepto original. Se guarda el original en el movimiento y la regla en la bóveda cifrada, con historial de deshacer y rehacer. El CSV, TSV y Excel comparten el mismo flujo; no hay lector de extractos PDF.

## Versión 2.11

La cola conserva la escritura en curso y sustituye las pendientes compatibles por la revisión más reciente. Solo combina trabajos con la misma base, clave, sal, archivo y política de escritura. Cada edición mantiene su registro de deshacer. El texto se serializa una vez y el cifrado se sigue realizando con AES-GCM.

Las nuevas instantáneas de IndexedDB guardan por separado la cabecera y los bytes cifrados de la lista decimal canónica. Al recuperar se reconstruye el JSON original y se comprueba su huella. Los registros antiguos y los formatos no canónicos mantienen la ruta de lectura anterior. No se convierte el historial existente en bloque. Las descargas conservan el formato habitual.

Con Chromium y Playwright, guardado.cjs prueba la cola, el cierre y la lectura de instantáneas. medicion.cjs crea un contexto temporal con datos ficticios. Elimina las instantáneas de ese contexto antes de cada medición. La variable HTML permite elegir una compilación anterior. N selecciona el número de movimientos y TRIALS el número de repeticiones. Para aislar la cuota del navegador, usa un proceso nuevo por muestra.

```sh
N=100000 TRIALS=1 node medicion.cjs
```

save y verify se expresan en milisegundos. bytes mide el contenido de una instantánea, sin metadatos ni compresión del almacenamiento. peakMB es el máximo muestreado de memoria de JavaScript y almacenamiento asociado informado por Chromium durante el guardado y la comprobación. No mide la memoria total del proceso.

### Referencia con 100.000 movimientos

Mediana de tres ejecuciones alternas por versión en Chromium 133, proceso nuevo por muestra, sin adjuntos. Se modificó un importe después de preparar la base y se comprobó la lectura posterior.

| Medición | 2.10.2 | 2.11 |
|---|---:|---:|
| Guardado local | 1.115 ms | 895 ms |
| Verificación | 904 ms | 692 ms |
| Memoria muestreada, mediana de máximos | 268 MB | 174 MB |
| Contenido de una instantánea | 52,52 MB | 14,71 MB |

La comparación usa procesos aislados porque un ensayo acumulativo anterior con 2.10.1 no completó la tercera escritura de 100.000 movimientos. No se determinó la causa. Los tiempos dependen del equipo, navegador y volumen de datos.
