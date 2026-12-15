# Auditoría de Gestor Financiero 2.19

## Cambios que afectan al usuario

- Una renovación prevista aparece en el calendario y en la previsión de cierre. No modifica el saldo real hasta que se registra. Las bajas por fecha limitan los vencimientos y un cargo vinculado no debe sumarse dos veces.
- Deshacer y rehacer recupera también la relación del movimiento con la suscripción.
- En la previsión mensual que parte del 31 de enero de 2027, las siguientes fechas son el 28 de febrero, el 31 de marzo y el 30 de abril.
- La lista y el calendario reutilizan el índice de movimientos. Se han eliminado recorridos y condiciones redundantes, sin añadir dependencias.

## Comprobaciones

Pasaron 62 pruebas del núcleo. Las pruebas de interfaz cubren, entre otros casos, el registro de cargos atrasados, las bajas, la reapertura, los préstamos y la navegación por 25 vistas en cuatro tamaños. Se usaron navegadores automatizados y tamaños simulados. Falta comprobar el comportamiento en dispositivos físicos.

Se generaron bóvedas ficticias en 24 versiones anteriores entre la 2.0 y la 2.18 y se abrieron en la 2.19. Se compararon el número de movimientos y préstamos, los importes en céntimos en su orden original y los nombres y presupuestos de las categorías. Las pruebas no cubren todas las combinaciones de campos ni certifican archivos personales dañados.

## Rendimiento local

Medianas de tres ejecuciones alternas por versión con Chromium 133 y datos ficticios de 60 meses. Cada celda muestra la 2.18 → la 2.19. Tiempos en milisegundos salvo indicación expresa.

| Movimientos | Búsqueda | Calendario | Lista | Inicio | Cifrado | Memoria JS en MB |
|---|---|---|---|---|---|---|
| 10.000 | 6,6 → 5 | 19,5 → 16,4 | 40,8 → 40 | 28,8 → 27,6 | 64 → 55 | 6 → 6,1 |
| 50.000 | 13,4 → 6,2 | 96,8 → 71,5 | 67,6 → 65,5 | 92,5 → 95,2 | 243 → 219 | 21,2 → 21,2 |
| 100.000 | 33 → 7,8 | 246,2 → 142,5 | 102,9 → 92,1 | 169,4 → 157,2 | 366 → 483 | 40,4 → 40,4 |

La prueba comprueba el saldo esperado y un máximo visible de 100 filas en estos conjuntos. La búsqueda mide el filtrado y la actualización del listado, sin esperar al repintado. La memoria corresponde al montón de JavaScript tras la recolección de basura. El texto cifrado de 100.000 movimientos ocupó unos 52,52 millones de caracteres en ambas versiones.

El cifrado de la muestra mayor tardó más aunque no cambió el algoritmo. Conviene repetirlo en equipos físicos y medir también el tiempo de escritura. Tres rondas no permiten aislar la causa. Esta revisión no incluye una auditoría criptográfica independiente.

Para repetir la medición, ejecutar `node compilar.cjs` y `node rendimiento.cjs` en la carpeta fuentes con Playwright instalado. La variable de entorno `HTML` permite seleccionar el archivo de referencia y `CHROME` permite elegir el ejecutable.
