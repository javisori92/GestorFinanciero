// Adaptador para comprobar y reutilizar el núcleo sin navegador.
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const files = [
  'Money',
  'Insights',
  'Automation',
  'LoanEngine',
  'LedgerEngine',
  'CreditEngine',
  'ForecastEngine',
  'Outlook',
  'Planning',
  'Decision',
  'CryptoVaultEngine',
  'Ledger',
  'Journal',
  'Sync',
  'Recovery',
  'FinanceCore',
];
const source = files
  .map((name) => fs.readFileSync(path.join(__dirname, 'src', name + '.js'), 'utf8'))
  .join('\n');
module.exports = vm.compileFunction(
  source +
    ';const Sync=createSync(memory);return {Automation,Insights,createSync,Conflict,Sync,Recovery,Decision,Planning,Outlook,FinanceCore,Money,LoanEngine,LedgerEngine,FinanceMath,PeriodReport,CryptoVaultEngine,shift,Journal,Integrity,Schema,VaultReader}',
  ['Decimal', 'memory'],
)(require('./vendor/decimal.js'), require('./memoria.cjs')());
