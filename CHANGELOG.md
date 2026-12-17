# Historial de Gestor Financiero

La [versión inicial](https://github.com/javisori92/GestorFinanciero/commit/6d84f0e876ad111f7b1880f25b436141194d2710) coincide byte por byte con el HTML original recibido. Ya incluía cifrado, movimientos, categorías, préstamos y análisis. Los cambios posteriores se han reconstruido a partir de las entregas conservadas, con un commit por versión. Las fechas de los commits indican el registro del historial.

## 2.0 · Panel personal, promedios y gestión de cuentas

- Nuevo inicio con disponible hasta fin de mes, saldo, previsión de cierre, compromisos y avisos.
- Gasto, ingreso y balance medios a 6 y 12 meses o para todo el historial. Revisión de meses incompletos, exclusión manual e inclusión opcional del mes en curso.
- Cuentas con saldos iniciales, asignación de movimientos, transferencias internas y control de pagos de cuotas.
- Calendario, objetivos de ahorro, bienes, deudas, valoraciones de patrimonio y simulación de compras.
- Copias locales cifradas, historial de versiones y papelera. Ampliación del modelo para conservar los nuevos datos al guardar.
- Navegación renovada y recursos integrados para abrir el HTML sin conexión.

## 2.1 · Cálculos decimales y código fuente modular

- Separación de la interfaz, el libro de cuentas, los cálculos de préstamos, las previsiones, el análisis de crédito y la persistencia.
- Operaciones decimales con decimal.js, redondeo de empates alejándose de cero y cálculo del balance medio antes del redondeo final.
- Índice de operaciones confirmadas por mes y cuenta. Separación de gastos pendientes y realizados.
- Compilación local de un único HTML, documentación del formato cifrado y 22 pruebas automatizadas.

## 2.2 · Historial de operaciones y protección frente a conflictos

- Registro cifrado de las últimas 250 operaciones y hasta 50 pasos de deshacer y rehacer en memoria. Atajos de teclado y vista de revisión.
- Validación de identificadores, fechas, importes, cuentas, transferencias y saldos. Migración del modelo interno a la versión 3, con el contenedor cifrado en versión 2.
- Comprobación de revisiones entre pestañas y huellas SHA-256 del archivo vinculado antes de guardar. Descarga de una copia independiente ante conflictos.
- Almacenamiento en IndexedDB para cargas grandes, paginación de movimientos y pruebas de rendimiento.
- 34 pruebas de lógica, con pruebas adicionales de sesiones, recuperación y cambios externos.

## 2.3 · Apertura de bóvedas y navegación renovada

- Selección del archivo antes de pedir la contraseña. Creación con nombre, confirmación y medidor de seguridad. Aviso de mayúsculas y errores en pantalla.
- Inicio con acceso a la demo, copia local, recuperación y ajustes. Archivos recientes opcionales en navegadores compatibles.
- Elección entre vincular el archivo o trabajar con una copia local. Protección ante la sustitución de copias distintas.
- Bloqueo manual o por inactividad con retorno a la vista anterior. Acciones separadas para cerrar y cambiar de bóveda.
- Nueva identidad visual, menú por áreas, navegación secundaria y barra inferior en móviles. Pruebas de acceso y reapertura.

## 2.4 · Gráficos interactivos, medias móviles y lista de movimientos

- Líneas, barras y áreas en las series temporales, ampliación, leyenda interactiva y preferencias por gráfico. Se conservan las distribuciones por categorías.
- Media discontinua del periodo y medias móviles de 3, 6 o 12 meses consecutivos válidos. Se consulta el historial anterior a la vista cuando es necesario. El mes en curso se marca con un asterisco y se excluye por defecto.
- Intervalos de 3, 6 y 12 meses, historial completo y fechas personalizadas en Informes. Patrimonio con valores negativos y huecos para valoraciones ausentes.
- Separadores finos, importes alineados, filtros y agrupación por día. Ajustes de tablas, tarjetas, formularios, financiación, modo oscuro y diseño móvil.
- Pruebas de interacción y navegación por 19 vistas. Verificación de compatibilidad de ida y vuelta con la 2.3 mediante datos ficticios.

## 2.5 · Movimientos avanzados y personalización

- Selección por página, edición en lote y envío a la papelera con confirmación. Las cuotas de préstamo quedan protegidas.
- Duplicación con aviso de coincidencias, conciliación, etiquetas y división de gastos puntuales en dos movimientos.
- Justificantes cifrados, filtros favoritos, reglas locales, ordenación y exportación de resultados filtrados.
- Personalización de Inicio, indicadores y gráfico, tema del sistema, navegación plegable, vista compacta y sección inicial configurable.
- Búsqueda global y ocultación visual de datos. Pruebas de interacción, deshacer y reapertura de la bóveda.
- [Hoja de ruta](./ROADMAP.md) con los diez puntos y su estado.

## 2.6 · Importación local de extractos

- Asistente para CSV, TSV y Excel .xlsx con elección de cuenta, hoja, encabezados, columnas, fechas y separadores.
- Importes con signo o columnas de cargo y abono. Validación de importes, fechas, divisas y celdas con fórmulas.
- Vista previa paginada, reglas locales, categorías editables, conciliación opcional y totales de las filas seleccionadas.
- Cotejo de posibles duplicados en la cuenta y en el propio extracto. Confirmación previa a la escritura.
- Registro y deshacer del lote en una sola operación. Pruebas de importación, reapertura y carga de 10.000 movimientos.

## 2.7 · Previsión y salud financiera

- Tres escenarios ajustables con desglose mensual, saldo libre tras reservas, cuotas y renovaciones anuales.
- Evolución del ahorro, gastos fijos, cuotas, autonomía y patrimonio. Alertas de gasto por categoría y objetivos personales cifrados.
- Pruebas de proyección, indicadores, edición de objetivos y reapertura. Se conserva el formato de la bóveda.

## 2.8 · Presupuestos inteligentes y suscripciones

- Planes por periodo, categoría y etiqueta. Proyectos con fecha final, acumulación opcional, ritmo de gasto y disponible diario.
- Servicios manuales y vinculados a cargos recurrentes, renovaciones estimadas, variaciones de precio, costes equivalentes y simulación de bajas.
- Guardado en la bóveda, historial y pruebas de calendario, importes, navegación y reapertura.

## 2.9 · Decisiones de compra e informes avanzados

- Comparación de dos compras con financiación, costes de uso, reventa, deuda pendiente y efecto sobre el balance mensual.
- Comparación interanual, mapa diario de gastos y flujos por categoría con acceso a movimientos.
- Exportación local de un informe PDF A4 y pruebas de cálculo, navegación y descarga. Sin cambios en el formato de la bóveda.

## 2.10 · Verificación, restauración y migraciones

- Vista previa de instantáneas y archivos externos, comparación por movimiento y restauración local con relectura de la copia anterior.
- Huellas SHA-256 para nuevas instantáneas, comprobación del cifrado y avisos de integridad. Migraciones por pasos con el esquema 3 y el contenedor 2.
- Pruebas de recuperación, compatibilidad y automatización en GitHub Actions.

## 2.10.1 · Privacidad y accesibilidad

- La vista previa se cierra al vencer el plazo de inactividad desde el inicio y desde una bóveda abierta. Una verificación tardía no vuelve a mostrar el resumen caducado.
- Nombres accesibles contextuales para editar y eliminar movimientos y editar categorías.
- Pruebas automáticas de caducidad, conservación de la copia local, nombres accesibles y foco. Sin cambios en el formato .vault.

## 2.10.2 · Conceptos de extractos y categorías en grupo

- Cambia la categoría de todas las filas del mismo concepto y tipo con un aviso en la vista previa.
- Renombra conceptos coincidentes, con confirmación de los cambios en el historial y memoria de nombres en la bóveda cifrada.
- Mantiene la detección de duplicados por concepto original y la posibilidad de deshacer el lote completo.

## 2.11 · Rendimiento y espacio de recuperación

- Una serialización por solicitud, agrupación de escrituras pendientes compatibles y cierre tras guardar la última edición.
- Instantáneas binarias cifradas en el historial del navegador y reconstrucción del archivo .vault con comprobación de huella.
- Pruebas de cola, conservación de datos e integridad y medición reproducible con historiales sintéticos.

## 2.11.1 · Selección de archivos en Safari

- Apertura y recuperación mediante el selector web sin filtro de extensión. Comprobación inicial del formato y aviso de archivo incorrecto.
- Prueba móvil en Chromium y WebKit con una bóveda sin tipo MIME específico. No se modifica el cifrado.

## 2.12 · Navegación adaptable y comparativas

- Barra inferior con acceso central para añadir movimientos hasta 720 px. Menú lateral compacto de 721 a 1120 px y menú completo en escritorio.
- Inicio con accesos desde las tarjetas y el mes. Cifras mensuales desplegables según las series visibles y etiquetas adaptadas al ancho del gráfico.
- Formulario de movimientos con etiquetas asociadas, teclado decimal, cierre con Escape y acciones al pie.
- Comparativa de compras con importes alineados por concepto y encabezados fijos.
- Pruebas de interfaz en Chromium y WebKit. Se mantiene el selector de archivos de Safari y el formato de bóveda de la 2.11.1.

## 2.13 · Separación del guardado y la plataforma

- Coordinación de escrituras, detección de conflictos y copias grandes reutilizables sin DOM.
- Adaptador web común para permisos, archivos y almacenamiento. Se conservan las claves, las bases de datos, el formato cifrado y el selector de Safari.
- Adaptador de pruebas en memoria y seis pruebas de concurrencia, fallos y recuperación en Node.
- Compatibilidad de ida y vuelta con la 2.12 comprobada con datos ficticios.

## 2.13.1 · Barra de estado en iPad

- Espacio superior mínimo de 28 px en iPad para evitar que la hora y la batería tapen la cabecera. Se respeta el margen del sistema cuando es mayor.
- Ajustes en la pantalla de apertura, avisos y ventanas superpuestas. Pruebas simuladas en vertical, horizontal y ventana estrecha.

## 2.13.2 · Ajuste de la cabecera en iPad

- Eliminado el margen fijo de 28 px y la detección de iPad. El navegador delimita la zona visible y la cabecera respeta el espacio que indique el sistema.
- Pruebas en cinco tamaños con margen superior de cero y con una zona segura simulada de 24 px.

## 2.14 · Comparación de bóvedas entre dispositivos

- Comparación de revisiones y movimientos al abrir un archivo con cambios. Permite cancelar, volver a la copia local o archivarla y abrir el archivo.
- Descarga cifrada antes de elegir. Se evita duplicar la instantánea del historial al importar y se vuelve a comprobar la copia local tras la decisión.
- Comprobación manual del archivo vinculado y automática al recuperar la visibilidad de la pestaña. Pausa del guardado si se detectan cambios externos.
- Pruebas en Chromium y WebKit. Se conserva el formato de la 2.13.2 y el ajuste de pantalla del iPad.

## 2.15 · Categorías para bóvedas nuevas

- Asistente opcional con 8 categorías de ingresos, 26 de gastos y 3 cuentas para ahorro, inversiones y emergencias. Presupuestos iniciales a cero.
- Iconos vectoriales, colores, favoritas, recientes, búsqueda, subcategorías y orden manual, alfabético o por frecuencia.
- Activación y desactivación, detección de nombres duplicados por tipo y restauración de opciones que falten.
- El catálogo no se instala al abrir una bóveda existente. Se comprueba la conservación de categorías y presupuestos anteriores.

## 2.16 · Movimientos realizados, pendientes y programados

- Historial de realizados por defecto y selector de meses independiente para cada vista. Las cuotas futuras se conservan en calendario y previsiones.
- Registro y reversión del anticipo de una cuota, con fecha efectiva e historial de cambios.
- Detección de posibles cuotas en extractos por cuenta, importe y fecha cercana. Conciliación opcional sin crear otro gasto.
- Pruebas de 14 cuotas futuras en Chromium y WebKit. Compatibilidad de ida y vuelta con datos de la 2.15 sin anticipos.

## 2.17 · Gestión de categorías para todas las bóvedas

- Favoritas, recientes, búsqueda, subcategorías, ordenación y desactivación disponibles en archivos anteriores sin instalar el catálogo.
- Importación selectiva con casillas inicialmente vacías. Las cuentas opcionales se eligen por separado.
- Conservación del icono anterior al editar. Pruebas de cancelación, importación de una sola categoría, conservación de presupuestos y reapertura.

## 2.18 · Renovaciones pendientes y baja de suscripciones

- Una renovación vencida sigue en Pendientes, sin afectar al saldo hasta registrar y confirmar el cargo. Se respeta el día de cobro de fin de mes.
- Dar de baja desde una fecha retira las previsiones de ese día en adelante, incluidas las recurrencias vinculadas, sin borrar cobros guardados ni pendientes anteriores a la baja.
- El botón Registrar vincula el cobro a su renovación, aunque el día de cargo real sea distinto. Se conserva el formato cifrado existente.

## 2.19 · Auditoría y optimización

- Renovaciones coherentes en calendario, previsión y movimientos. Se respeta la baja por fecha y se conserva el vínculo del cargo al deshacer y rehacer.
- Recuperación del día original tras un mes corto en las previsiones mensuales.
- Reutilización del índice de movimientos y reducción de recorridos del historial.
- Pruebas de navegación, suscripciones y rendimiento. [Resultados y límites](AUDITORIA-2.19.md).

## 2.20 · Inicio, navegación y gráficos

- Ingresos y gastos del mes junto al disponible. Resumen compacto y controles del gráfico bajo la figura en móvil.
- Periodo de 6 meses, 12 meses o todo el historial con preferencia local, medias de meses completos y pruebas del foco al cambiar de periodo.
- Navegación activa destacada, tema oscuro, ajustes de contraste, formularios, divisores y transiciones que respetan la preferencia de movimiento reducido.
- Se conserva el formato de las bóvedas y la configuración previa de Inicio.

## 2.21 · Asistente financiero local

- Comparaciones por categoría con el mismo día de corte, umbrales explícitos y detalle mensual.
- Proyección de saldos por fecha y aviso de posible saldo negativo antes del cierre.
- Escenarios de ahorro por compras frecuentes en lugar del consejo fijo de transferir el 20 % de la nómina.
- Pruebas del núcleo, de la interacción con el selector y de la visualización de los datos. Se mantiene el formato de la bóveda.

## 2.22 · Automatizaciones con vista previa

- Reglas por texto, cuenta, tipo e intervalo de importe. Edición y pausa, con soporte de reglas anteriores.
- Clasificación compartida por el formulario y los extractos. Reclasificación selectiva con revisión, confirmación y deshacer.
- Programación local de operaciones puntuales y series de hasta 36 fechas. Detección de posibles duplicados y confirmación manual o automática en fecha.
- Pruebas de límites, calendario, bóveda cifrada, selección, historial y reapertura.

## 2.23 · Seguridad, privacidad y recuperación

- Comprobación de caducidad antes de registrar la primera interacción. Nuevo intervalo de un minuto y bloqueo opcional al ocultar la pestaña.
- Verificación de contraseña en acciones sensibles, repetición de la nueva contraseña y mensajes diferenciados si solo se actualiza un destino.
- Copias cifradas verificadas en memoria, descarga sin restauración y detalle adicional de las diferencias entre versiones.
- Pruebas de contraseña incorrecta, fallo de guardado, rotación, descarga, caducidad y segundo plano. El formato .vault se mantiene.

## Verificación de index.html

| Versión | SHA-256 |
|---|---|
| Original | `fd687932c07216cd76fca873cbdaa87a6e284610cc96d89fae2a0e17e41d4716` |
| 2.0 | `65540b51b2c3afb9ec341159ac8bcc8547df389b4380a245542e372139dc64ef` |
| 2.1 | `8627de26a2ae7a8e16c6726c2ecacde3f0065af4c0851ced6f3768dfd34daa4b` |
| 2.2 | `72ea7037355055197245150d10b25f24aa7a95f54ffbd42ac7beded7000de41b` |
| 2.3 | `05a4bca5edb25a0c3a7eb447ff780f3c12cf1c3777261912575003c00c25842b` |
| 2.4 | `3053fea0f710fe93d53a342b3e13d43b7905a4b89c807484d58b0deabf71e3e9` |
| 2.5 | `7e707b4052563b476c763f59c43f40459b9dfd644943c7260e4b6336587fe9a2` |
| 2.6 | `66ed7b170ad02024a3118e4c755f91f174c81415b00b50745c8ca6a0e73ee49d` |
| 2.7 | `eb4645006fa55a46a4e72f5555c07848eea98560dda5926bdf1b54bb9545d444` |
| 2.8 | `bcb04e2934d8166233a6eecb0b442748e9780d5cfa525337267ec3743c57e8d5` |
| 2.9 | `9216de3e2f64ea1f9eb1808c5badc92bc96f96e4971748b6764853aa836253f7` |
| 2.10 | `a61c3e62a22ec4a43a9050607c0b4575339dc8a8a5c7978533846e37ee103d55` |
| 2.10.1 | `88296850643217bc2f3cf866411c95b5f281ce1bfb192da4b71ce34a21bfc187` |
| 2.10.2 | `282c683919b3a467e18f68a1dad2ac8747f41442091779142a09c1cea6134d57` |
| 2.11 | `fb0b861e950ffc4e9a4edbf19a449ecd50f240d687762c8548045f45a5344a4e` |
| 2.11.1 | `525115c18a0cd5ebc5a58249ac99118d50a0e28e9099af76b1ce20ed36680b2e` |
| 2.12 | `880a679de2a8ddaca3b2a9086179330434ebd4ae9a9c469603dd51fccdeca8eb` |
| 2.13 | `585b416f26af3b9cb542eb179c0e3b67168fce2cda64cfd4f2da27d213212ee9` |
| 2.13.1 | `6739991f70d64eec27418a3aa7e0831d0981cec7bdb26b961c3946998addf115` |
| 2.13.2 | `2839b4d880613354c799d67e77f1e0d243492130cbde1134107217d039edd5de` |
| 2.14 | `94e5154a7d163dea35a7218a1e288f8424517c47cc443068e099fd5cd5ae8a2f` |
| 2.15 | `4604aaa9706a4edc730aaaec0ab3b66164e8b2184d56ce34e721ff39286c2d91` |
| 2.16 | `687b7ea208385b910d3119a6f9bb4c1d309849d186a9ccdeb5ead718a11bdae2` |
| 2.17 | `f00961c8684a95b3c5e891cf2ad290072619564e25f3717cc5e593fbbdce4d7a` |
| 2.18 | `38fb0538df4e2e691361ea1ef0126e7ef850c3b02e34bf5f8ec092e672b931dd` |
| 2.19 | `d8e8898c5fbfb07ae5b4f3b16b9466d76bfd4ada271613a5810154d5b721e56b` |
| 2.20 | `e1e6df43bf76a783a6bc7c7daaf9cdaee79832af44eb6898fba9c597685b51bf` |
| 2.21 | `e2821ca91985da094f7c5dec594dbf1a8e0c8f2fd4a1650ea2f34c6e29549215` |
| 2.22 | `e1c21526c8f912c39d6ed37947242089ab932d575d0cb13e4d40fe362f48f23f` |
| 2.23 | `7f748b36ff7e41f23cce7cf537205c035d797cadb6d18eb87d17cb887aec67d1` |
