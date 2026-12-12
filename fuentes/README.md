# Gestor Financiero 2.1

## Preparar el HTML

Abre una terminal en la carpeta descomprimida. Con Node.js 22 o posterior, ejecuta estos comandos. Se ha probado con Node.js 24.

```sh
node pruebas.cjs
node compilar.cjs
```

El segundo comando genera Gestor_Financiero_2.1.html junto a la plantilla. Puedes abrir el HTML generado sin Node.js ni conexión. El proyecto incluye las dependencias necesarias. Edita los archivos de src y plantilla.html antes de volver a compilar.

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
