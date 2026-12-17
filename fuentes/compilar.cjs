const fs = require('node:fs');
process.chdir(__dirname);
const read = (f) => fs.readFileSync(f, 'utf8');
const order = [
  'Money',
  'Insights',
  'Automation',
  'LoanEngine',
  'ForecastEngine',
  'LedgerEngine',
  'CreditEngine',
  'VaultStore',
  'CryptoVaultEngine',
  'Ledger',
  'Versions',
  'Recovery',
  'Sync',
  'BrowserPlatform',
  'Journal',
  'VaultReview',
  'Catalog',
  'FinanceCore',
  'FinanceApp',
  'SecurityUI',
  'HistoryUI',
  'Access',
  'Shell',
  'Trends',
  'MovementViews',
  'AutomationUI',
  'Workspace',
  'Statement',
  'ImportUI',
  'Outlook',
  'Planning',
  'Decision',
  'DecisionUI',
  'ReportPDF',
  'PlanningUI',
  'OutlookUI',
];
const scripts = ['vendor/decimal.js', ...order.map((k) => 'src/' + k + '.js')]
  .map((file) => '<script>\n// ' + file + '\n' + read(file) + '\n</script>')
  .join('\n');
fs.writeFileSync(
  'Gestor_Financiero_2.23.html',
  read('plantilla.html')
    .replace('</head>', () => '<style>' + read('interfaz.css') + '</style></head>')
    .replace('<!--COMPONENTES-->', () => scripts),
);
