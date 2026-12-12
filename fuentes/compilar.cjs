const fs = require('node:fs');
process.chdir(__dirname);
const read = (f) => fs.readFileSync(f, 'utf8');
const order = [
  'Money',
  'LoanEngine',
  'ForecastEngine',
  'LedgerEngine',
  'CreditEngine',
  'VaultStore',
  'CryptoVaultEngine',
  'Ledger',
  'Versions',
  'Sync',
  'Journal',
  'FinanceCore',
  'FinanceApp',
  'HistoryUI',
];
const scripts = ['vendor/decimal.js', ...order.map((k) => 'src/' + k + '.js')]
  .map((file) => '<script>\n// ' + file + '\n' + read(file) + '\n</script>')
  .join('\n');
fs.writeFileSync(
  'Gestor_Financiero_2.2.html',
  read('plantilla.html').replace('<!--COMPONENTES-->', () => scripts),
);
