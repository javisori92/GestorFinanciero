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

## Verificación de index.html

| Versión | SHA-256 |
|---|---|
| Original | `fd687932c07216cd76fca873cbdaa87a6e284610cc96d89fae2a0e17e41d4716` |
| 2.0 | `65540b51b2c3afb9ec341159ac8bcc8547df389b4380a245542e372139dc64ef` |
| 2.1 | `8627de26a2ae7a8e16c6726c2ecacde3f0065af4c0851ced6f3768dfd34daa4b` |
