// Núcleo de cálculo. No utiliza el DOM ni almacenamiento del navegador.
const uid = () => crypto.randomUUID();
const safeId = (s) => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,140}$/.test(s);
const coreCurrency = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  useGrouping: 'always',
});
function isValidISODate(value) {
  const text = String(value ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T12:00:00`);
  return (
    Number.isFinite(date.getTime()) &&
    date.getFullYear() === Number(text.slice(0, 4)) &&
    date.getMonth() + 1 === Number(text.slice(5, 7)) &&
    date.getDate() === Number(text.slice(8, 10))
  );
}
class FinanceCore {
  constructor(db) {
    this.loansEngine = new LoanEngine(this);
    this.forecastEngine = new ForecastEngine(this);
    this.ledgerEngine = new LedgerEngine(this);
    this.creditEngine = new CreditEngine(this);

    this.selectedMonth = db?.selectedMonth || this.monthKeyFromDate(new Date());
    this.db = db || this.getEmptyDefaultDB();
    this.setupPlus();
  }
  monthKeyFromDate(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }
  localDateInputValue(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  getEmptyDefaultDB() {
    return {
      transactions: [],
      selectedMonth: this.selectedMonth || this.monthKeyFromDate(new Date()),
      categories: [
        {
          id: 'cat_salario',
          name: 'Salario e Ingresos',
          type: 'income',
          icon: '💰',
          color: '#30D158',
          budget: 0,
          group: 'savings',
        },
        {
          id: 'cat_vivienda',
          name: 'Vivienda y Alquiler',
          type: 'expense',
          icon: '🏠',
          color: '#0A84FF',
          budget: 1200,
          group: 'needs',
        },
        {
          id: 'cat_alimentacion',
          name: 'Supermercado y Comida',
          type: 'expense',
          icon: '🛒',
          color: '#FF9F0A',
          budget: 450,
          group: 'needs',
        },
        {
          id: 'cat_ocio',
          name: 'Ocio y Restaurantes',
          type: 'expense',
          icon: '🍿',
          color: '#BF5AF2',
          budget: 250,
          group: 'wants',
        },
        {
          id: 'cat_suscripciones',
          name: 'Servicios y Suscripciones',
          type: 'expense',
          icon: '📱',
          color: '#FF453A',
          budget: 80,
          group: 'wants',
        },
        {
          id: 'cat_inversion',
          name: 'Inversión y Ahorro',
          type: 'expense',
          icon: '📈',
          color: '#30D158',
          budget: 500,
          group: 'savings',
        },
        {
          id: 'cat_prestamos',
          name: 'Préstamos y Financiación',
          type: 'expense',
          icon: '🏦',
          color: '#64D2FF',
          budget: 0,
          group: 'needs',
        },
      ],
      loans: [],
      settings: { currency: '€' },
    };
  }
  formatCurrency(amount) {
    return coreCurrency.format(Money.round(amount) || 0);
  }
  getTransactionsForMonth(...args) {
    return this.ledgerEngine.getTransactionsForMonth(...args);
  }
  getLoanTypes(...args) {
    return this.loansEngine.getLoanTypes(...args);
  }
  getLoanFrequencies(...args) {
    return this.loansEngine.getLoanFrequencies(...args);
  }
  sanitizeLoanRecord(...args) {
    return this.loansEngine.sanitizeLoanRecord(...args);
  }
  resolveLoanAmounts(...args) {
    return this.loansEngine.resolveLoanAmounts(...args);
  }
  getLoanSchedule(...args) {
    return this.loansEngine.getLoanSchedule(...args);
  }
  getLoanTransactions(...args) {
    return this.loansEngine.getLoanTransactions(...args);
  }
  getAllTransactions(...args) {
    return this.ledgerEngine.getAllTransactions(...args);
  }
  getBalanceTransactions(...args) {
    return this.ledgerEngine.getBalanceTransactions(...args);
  }
  getLoanStats(...args) {
    return this.loansEngine.getLoanStats(...args);
  }
  getLoanTotal(...args) {
    return this.loansEngine.getLoanTotal(...args);
  }
  getLoanSettlement(...args) {
    return this.loansEngine.getLoanSettlement(...args);
  }
  getLoanInstallmentsTotal(...args) {
    return this.loansEngine.getLoanInstallmentsTotal(...args);
  }
  getLoanSeries(...args) {
    return this.loansEngine.getLoanSeries(...args);
  }
  normalizeConcept(value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  addMonthsClamped(isoDate, months) {
    const [year, month, day] = isoDate.split('-').map(Number);
    const first = new Date(year, month - 1 + months, 1);
    const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    return new Date(first.getFullYear(), first.getMonth(), Math.min(day, lastDay));
  }
  isRecurringTx(...args) {
    return this.forecastEngine.isRecurringTx(...args);
  }
  getRecurringSeries(...args) {
    return this.forecastEngine.getRecurringSeries(...args);
  }
  getRecurringSummary(...args) {
    return this.forecastEngine.getRecurringSummary(...args);
  }
  getRecurringDue(...args) {
    return this.forecastEngine.getRecurringDue(...args);
  }
  getVariableMonthlyAverage(...args) {
    return this.forecastEngine.getVariableMonthlyAverage(...args);
  }
  getMonthExpenseForecast(...args) {
    return this.forecastEngine.getMonthExpenseForecast(...args);
  }
  getTxPeriodMonths(...args) {
    return this.forecastEngine.getTxPeriodMonths(...args);
  }
  getDefaultReferenceRates(...args) {
    return this.creditEngine.getDefaultReferenceRates(...args);
  }
  sanitizeReferenceRates(...args) {
    return this.creditEngine.sanitizeReferenceRates(...args);
  }
  getReferenceRates(...args) {
    return this.creditEngine.getReferenceRates(...args);
  }
  computeAPR(...args) {
    return this.creditEngine.computeAPR(...args);
  }
  impliedPeriodicRate(...args) {
    return this.creditEngine.impliedPeriodicRate(...args);
  }
  annuityPayment(...args) {
    return this.creditEngine.annuityPayment(...args);
  }
  getFinanceSnapshot(...args) {
    return this.forecastEngine.getFinanceSnapshot(...args);
  }
  buildCapacityIndicators(...args) {
    return this.creditEngine.buildCapacityIndicators(...args);
  }
  evaluateFinancing(...args) {
    return this.creditEngine.evaluateFinancing(...args);
  }
  buildNewLoanFinance(...args) {
    return this.creditEngine.buildNewLoanFinance(...args);
  }
  setupPlus() {
    this.db.plus ??= Ledger.read();
    this.p = this.db.plus;
    this.ledgerEngine.clear();
  }
  paid(...args) {
    return this.loansEngine.paid(...args);
  }
  done(...args) {
    return this.ledgerEngine.done(...args);
  }
  state(...args) {
    return this.ledgerEngine.state(...args);
  }
  accountId(...args) {
    return this.ledgerEngine.accountId(...args);
  }
  accountName(...args) {
    return this.ledgerEngine.accountName(...args);
  }
  balances(...args) {
    return this.ledgerEngine.balances(...args);
  }
  totalCash(...args) {
    return this.ledgerEngine.totalCash(...args);
  }
  months(...args) {
    return this.ledgerEngine.months(...args);
  }
  planned(...args) {
    return this.forecastEngine.planned(...args);
  }
  plan(...args) {
    return this.forecastEngine.plan(...args);
  }
}
class VaultReader {
  constructor(ctx) {
    this.ctx = ctx;
  }
  normalizeVaultData(raw) {
    raw = Schema.migrate(raw);
    if (
      !raw ||
      typeof raw !== 'object' ||
      !Array.isArray(raw.transactions) ||
      !Array.isArray(raw.categories)
    ) {
      throw new Error('El archivo no contiene una bóveda financiera válida.');
    }
    const validId = (value) => /^[A-Za-z0-9_-]{1,100}$/.test(String(value ?? ''));
    const categoryIdMap = new Map();
    const usedCategoryIds = new Set();
    const categories = raw.categories.map((source, index) => {
      if (!source || typeof source !== 'object')
        throw new Error('Hay una categoría no válida en el archivo.');
      const originalId = String(source.id ?? '');
      let id =
        validId(originalId) && !usedCategoryIds.has(originalId) ? originalId : `cat_import_${index + 1}`;
      while (usedCategoryIds.has(id)) id = 'cat_' + uid();
      usedCategoryIds.add(id);
      if (originalId && !categoryIdMap.has(originalId)) categoryIdMap.set(originalId, id);
      const type = source.type === 'income' ? 'income' : 'expense';
      const groupCandidate = source.group || source.bucket;
      const group = ['needs', 'wants', 'savings'].includes(groupCandidate) ? groupCandidate : 'wants';
      const budgetValue = Number(source.budget ?? 0);
      return {
        id,
        name:
          String(source.name ?? 'Categoría')
            .trim()
            .slice(0, 100) || 'Categoría',
        type,
        icon: String(source.icon ?? '🏷️').slice(0, 32),
        color: /^#[0-9a-fA-F]{6}$/.test(String(source.color ?? '')) ? String(source.color) : '#0A84FF',
        budget: Number.isFinite(budgetValue) && budgetValue >= 0 ? Money.round(budgetValue) : 0,
        group,
        ...(raw.plus?.catalog215
          ? {
              ...(typeof source.glyph215 === 'string' && validId(source.glyph215)
                ? { glyph215: source.glyph215 }
                : {}),
              ...(source.off215 === true ? { off215: true } : {}),
              ...(source.star215 === true ? { star215: true } : {}),
              ...(Number.isSafeInteger(source.rank215) ? { rank215: source.rank215 } : {}),
              ...(validId(source.parent215) && source.parent215 ? { parent215: source.parent215 } : {}),
            }
          : {}),
      };
    });
    const usedTxIds = new Set();
    const transactions = raw.transactions.map((source, index) => {
      if (!source || typeof source !== 'object')
        throw new Error('Hay una transacción no válida en el archivo.');
      const amount = cents(source.amount) / 100;
      const date = String(source.date ?? '');
      if (!Number.isFinite(amount) || amount <= 0 || !isValidISODate(date)) {
        throw new Error(`La transacción ${index + 1} tiene un importe o una fecha no válidos.`);
      }
      const type = source.type === 'income' || source.type === 'expense' ? source.type : null;
      if (!type) throw new Error(`La transacción ${index + 1} tiene un tipo no válido.`);
      const originalId = String(source.id ?? '');
      let id = validId(originalId) && !usedTxIds.has(originalId) ? originalId : `tx_import_${index + 1}`;
      while (usedTxIds.has(id)) id = 'tx_' + uid();
      usedTxIds.add(id);
      const oldCategory = String(source.category ?? source.categoryId ?? '');
      const category = categoryIdMap.get(oldCategory) || '';
      const recurrenceSource = source.recurrence || (source.recurring ? 'monthly' : 'none');
      const recurrence = ['none', 'monthly', 'annual'].includes(recurrenceSource)
        ? recurrenceSource
        : 'none';
      return {
        id,
        concept: String(source.concept ?? source.description ?? '')
          .trim()
          .slice(0, 180),
        amount,
        type,
        category,
        date,
        recurrence,
        notes: String(source.notes ?? '').slice(0, 1000),
        ...(Ledger.validConcept(source.sourceConcept) ? { sourceConcept: source.sourceConcept } : {}),
      };
    });
    const usedLoanIds = new Set();
    const loans = (Array.isArray(raw.loans) ? raw.loans : []).map((source, index) => {
      let clean;
      try {
        clean = this.ctx.sanitizeLoanRecord(source);
      } catch (error) {
        throw new Error(`El préstamo ${index + 1}: ${error.message}`);
      }
      let id = validId(clean.id) && !usedLoanIds.has(clean.id) ? clean.id : `loan_import_${index + 1}`;
      while (usedLoanIds.has(id)) id = 'loan_' + uid();
      usedLoanIds.add(id);
      return { ...clean, id, category: categoryIdMap.get(clean.category) || '' };
    });
    const selectedMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(raw.selectedMonth ?? ''))
      ? raw.selectedMonth
      : this.ctx.monthKeyFromDate(new Date());
    const referenceRates = this.ctx.sanitizeReferenceRates(raw.settings && raw.settings.referenceRates);
    return {
      schemaVersion: Schema.version,
      vaultName: typeof raw.vaultName === 'string' ? raw.vaultName.slice(0, 200) : '',
      revision: raw.revision,
      audit: raw.audit.slice(0, 250),
      plus: Ledger.read(raw.plus),
      transactions,
      categories: categories.length ? categories : this.ctx.getEmptyDefaultDB().categories,
      loans,
      settings: referenceRates ? { currency: '€', referenceRates } : { currency: '€' },
      selectedMonth,
    };
  }
}
