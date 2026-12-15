class ForecastEngine {
  constructor(context) {
    this.ctx = context;
  }
  getRecurringSeries(refDate = new Date(), { includeLoans = true } = {}) {
    const refKey = this.ctx.monthKeyFromDate(refDate);
    const [refYear, refMonth] = refKey.split('-').map(Number);
    const refIndex = refYear * 12 + refMonth;
    const cutoff = this.ctx.localDateInputValue(new Date(refYear, refMonth, 0));
    const groups = new Map();
    this.ctx.db.transactions.forEach((tx) => {
      if (!this.isRecurringTx(tx) || !isValidISODate(tx.date) || tx.date > cutoff) return;
      const key = [
        tx.type,
        tx.category,
        tx.recurrence,
        this.ctx.accountId(tx),
        this.ctx.normalizeConcept(tx.concept),
      ].join('|');
      const month = tx.date.slice(0, 7);
      const group = groups.get(key);
      if (!group || month > group.month) groups.set(key, { month, txs: [tx] });
      else if (month === group.month) group.txs.push(tx);
    });
    const series = [];
    groups.forEach((group, key) => {
      const [lastYear, lastMonth] = group.month.split('-').map(Number);
      const gap = refIndex - (lastYear * 12 + lastMonth);
      const first = group.txs[0];
      if (gap > (first.recurrence === 'monthly' ? 12 : 24)) return;
      group.txs.forEach((tx, position) => {
        const amount = cents(tx.amount) / 100;
        if (amount <= 0) return;
        series.push({
          key: `${key}#${position}`,
          tx,
          type: tx.type,
          recurrence: tx.recurrence,
          amount,
          monthlyAmount: tx.recurrence === 'annual' ? Money.monthly(amount, 0, 12) : amount,
          periodMonths: tx.recurrence === 'annual' ? 12 : 1,
          lastDate: tx.date,
        });
      });
    });
    if (includeLoans) series.push(...this.ctx.getLoanSeries(refDate));
    return series;
  }
  getRecurringSummary(refDate = new Date()) {
    const policy = Planning.serviceContext(this.ctx);
    const date = this.ctx.localDateInputValue(refDate);
    const series = this.getRecurringSeries(refDate).filter(
      ({ tx }) => !Planning.blocksForecast(this.ctx, policy, tx, date),
    );
    const sumBy = (type) =>
      Money.total(
        series.filter((item) => item.type === type),
        (item) => item.monthlyAmount,
      );
    const income = sumBy('income');
    const expense = sumBy('expense');
    // Parte del importe mensual que viene de prorratear pagos anuales o cuotas no mensuales.
    const proratedOf = (type) => {
      const items = series.filter((item) => item.type === type && item.periodMonths > 1);
      return { monthly: Money.total(items, (item) => item.monthlyAmount), count: items.length };
    };
    return {
      series,
      income,
      expense,
      net: Money.add(income, -expense),
      prorated: { income: proratedOf('income'), expense: proratedOf('expense') },
    };
  }
  getRecurringDue(today = new Date(), horizonDays = 45, policy = Planning.serviceContext(this.ctx)) {
    const todayISO = this.ctx.localDateInputValue(today);
    const horizonISO = this.ctx.localDateInputValue(
      new Date(today.getFullYear(), today.getMonth(), today.getDate() + horizonDays),
    );
    const currentIndex = today.getFullYear() * 12 + today.getMonth();
    const dueItems = [];
    const keyOf = (tx, key) =>
      JSON.stringify([
        key,
        tx.recurrence,
        tx.category,
        tx.type,
        this.ctx.accountId(tx),
        this.ctx.normalizeConcept(tx.concept),
      ]);
    const scheduled = new Set(
      this.ctx.db.transactions
        .filter((t) => this.isRecurringTx(t))
        .map((t) => keyOf(t, t.date.slice(0, 7))),
    );
    this.getRecurringSeries(today, { includeLoans: false }).forEach((item) => {
      const [lastYear, lastMonth, lastDay] = item.lastDate.split('-').map(Number);
      const lastIndex = lastYear * 12 + (lastMonth - 1);
      let due;
      if (item.recurrence === 'monthly') {
        // Si este mes todavía no está registrado, toca este mes; si ya lo está, el siguiente.
        due =
          lastIndex < currentIndex
            ? this.ctx.addMonthsClamped(
                `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
                0,
              )
            : this.ctx.addMonthsClamped(item.lastDate, 1);
      } else {
        due = this.ctx.addMonthsClamped(item.lastDate, 12);
      }
      let dueISO = this.ctx.localDateInputValue(due);
      const firstDue = dueISO;
      let first = true;
      let guard = 0;
      while (dueISO <= horizonISO && guard++ < 6) {
        if (Planning.blocksForecast(this.ctx, policy, item.tx, dueISO)) break;
        if (!scheduled.has(keyOf(item.tx, dueISO.slice(0, 7))))
          dueItems.push({ ...item, dueISO, overdue: first && dueISO < todayISO });
        if (item.recurrence !== 'monthly') break;
        dueISO = Planning.move(firstDue.slice(0, 8) + String(lastDay).padStart(2, '0'), guard);
        first = false;
      }
    });
    // Cuotas de préstamos previstas en el periodo (ya se registran solas, por eso nunca están "sin registrar").
    (this.ctx.db.loans || []).forEach((loan) => {
      this.ctx.getLoanSchedule(loan).forEach((item) => {
        if (item.date < todayISO || item.date > horizonISO || this.ctx.paid(loan, item, todayISO))
          return;
        dueItems.push({
          key: `loan:${loan.id}:${item.number}`,
          tx: {
            id: `loan_${loan.id}_${item.number}`,
            concept: `${loan.name} · cuota ${item.number}/${loan.installments}`,
            category: loan.category,
            type: 'expense',
          },
          type: 'expense',
          recurrence: 'monthly',
          amount: item.amount,
          monthlyAmount: item.amount,
          periodMonths: Number(loan.frequency) || 1,
          lastDate: item.date,
          dueISO: item.date,
          overdue: false,
          isLoan: true,
          loanId: loan.id,
        });
      });
    });
    return dueItems.sort((a, b) => a.dueISO.localeCompare(b.dueISO) || b.amount - a.amount);
  }
  getVariableMonthlyAverage() {
    const currentKey = this.ctx.monthKeyFromDate(new Date());
    const [selYear, selMonth] = this.ctx.selectedMonth.split('-').map(Number);
    const selectedIndex = selYear * 12 + (selMonth - 1);
    const lastIndex = this.ctx.selectedMonth < currentKey ? selectedIndex : selectedIndex - 1;
    const keyFromIndex = (index) =>
      `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
    const gather = (monthKeys) => {
      const withData = monthKeys.filter(
        (key) =>
          this.ctx.p.review[key] === 'yes' ||
          (this.ctx.p.review[key] !== 'skip' && this.ctx.getTransactionsForMonth(key).length > 0),
      );
      const totals = { income: 0, expense: 0 };
      withData.forEach((key) => {
        this.ctx
          .getTransactionsForMonth(key)
          .filter((tx) => !this.isRecurringTx(tx))
          .forEach((tx) => {
            if (tx.type === 'income') totals.income = Money.add(totals.income, tx.amount);
            else if (tx.type === 'expense') totals.expense = Money.add(totals.expense, tx.amount);
          });
      });
      const count = withData.length;
      return {
        income: count ? Money.divide(totals.income, count) : 0,
        expense: count ? Money.divide(totals.expense, count) : 0,
        months: count,
      };
    };
    let result = gather([0, 1, 2].map((i) => keyFromIndex(lastIndex - i)));
    let partial = false;
    if (result.months === 0) {
      result = gather([this.ctx.selectedMonth]);
      partial = result.months > 0;
    }
    return { ...result, partial };
  }
  fixedExpense(t) {
    return this.isRecurringTx(t) || !!t.renewal218 || !!this.ctx.p.subCharges218?.[t.id];
  }
  getMonthExpenseForecast(monthKey) {
    const now = new Date();
    const currentKey = this.ctx.monthKeyFromDate(now);
    const expenses = this.ctx.getTransactionsForMonth(monthKey).filter((tx) => tx.type === 'expense');
    const sumAmount = (list) => Money.total(list, (tx) => Number(tx.amount) || 0);
    const total = sumAmount(expenses);
    if (monthKey < currentKey) return { status: 'closed', total };
    if (monthKey > currentKey)
      return {
        status: 'future',
        total:
          sum(
            this.ctx
              .getAllTransactions()
              .filter((t) => t.date.startsWith(monthKey) && t.type === 'expense'),
            (t) => cents(t.amount),
          ) / 100,
      };
    const [year, month] = monthKey.split('-').map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const elapsed = Math.max(1, now.getDate());
    const fixedRegistered = sumAmount(expenses.filter((tx) => this.fixedExpense(tx)));
    const variableSoFar = Money.add(total, -fixedRegistered);
    const plan = this.plan();
    const pendingItems = plan.a.filter((t) => t.type === 'expense' && this.fixedExpense(t));
    const fixedPending = Money.total(pendingItems);
    const variableForecast = Money.add(
      variableSoFar,
      (plan.extra + plan.booked + plan.due) / 100,
      -fixedPending,
    );
    // Pagos anuales o no mensuales incluidos en los fijos de este mes (se cuentan enteros, sin prorratear).
    const proratedRegistered = expenses.filter(
      (tx) => this.isRecurringTx(tx) && this.getTxPeriodMonths(tx) > 1,
    );
    const proratedPending = pendingItems.filter((t) => this.getTxPeriodMonths(t) > 1);
    return {
      status: 'current',
      total,
      fixedRegistered,
      fixedPending,
      variableSoFar,
      variableForecast,
      projected: Money.add(total, (plan.extra + plan.booked + plan.due) / 100),
      elapsed,
      daysInMonth,
      proratedCount: proratedRegistered.length + proratedPending.length,
      proratedCharged: Money.total([...proratedRegistered, ...proratedPending]),
      proratedEquivalent: Money.total([...proratedRegistered, ...proratedPending], (t) =>
        Money.monthly(t.amount, 0, this.getTxPeriodMonths(t)),
      ),
    };
  }
  getTxPeriodMonths(tx) {
    if (tx.loanId && tx.installment > 0) {
      const loan = (this.ctx.db.loans || []).find((l) => l.id === tx.loanId);
      return Number(loan && loan.frequency) || 1;
    }
    return tx.recurrence === 'annual' ? 12 : 1;
  }
  isRecurringTx(tx) {
    return (
      tx &&
      ((tx.loanId && tx.installment > 0) || tx.recurrence === 'monthly' || tx.recurrence === 'annual')
    );
  }
  planned() {
    const index = this.ctx.ledgerEngine.index();
    if (index.planned) return [...index.planned];
    const arr = [...index.pending],
      policy = Planning.serviceContext(this.ctx);
    for (const i of this.getRecurringDue(new Date(), 95, policy)) {
      if (
        i.isLoan ||
        (i.type === 'expense' && policy.managed.has(Planning.recurrenceKey(this.ctx, i.tx)))
      )
        continue;
      arr.push({ ...i.tx, date: i.dueISO, amount: i.amount, estimate: true });
    }
    for (const t of Planning.renovations(this.ctx, index.day, policy))
      arr.push({ ...t, estimate: true });
    index.planned = arr;
    return [...arr];
  }
  plan() {
    let k = this.ctx.localDateInputValue().slice(0, 7),
      a = this.planned().filter((t) => t.date.slice(0, 7) <= k),
      e = a.filter((t) => t.type === 'expense'),
      booked = sum(
        e.filter((t) => !t.estimate),
        (t) => cents(t.amount),
      ),
      due = sum(
        e.filter((t) => t.estimate),
        (t) => cents(t.amount),
      ),
      inc = sum(
        a.filter((t) => t.type === 'income'),
        signed,
      );
    let d = new Date(),
      days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(),
      hist = this.ctx.months(3, false).filter((r) => r.used);
    let variable = (m) =>
      sum(
        this.ctx
          .getTransactionsForMonth(m)
          .filter((t) => !this.fixedExpense(t) && t.type === 'expense' && !t.loanId),
        (t) => cents(t.amount),
      );
    let extra = Money.divide(
      new D(hist.length ? sum(hist, (r) => variable(r.k)) : variable(k)).times(days - d.getDate()),
      hist.length ? hist.length * days : d.getDate(),
      0,
    );
    extra = Math.max(
      0,
      extra -
        sum(
          e.filter((t) => !t.loanId && !this.fixedExpense(t)),
          (t) => cents(t.amount),
        ),
    );
    let cash = this.ctx.totalCash(),
      reserved = sum(this.ctx.p.goals, (g) => +g.value),
      available = cash - reserved - booked - due - extra;
    return {
      a,
      booked,
      due,
      inc,
      extra,
      cash,
      reserved,
      available,
      closing: cash + inc - booked - due - extra,
      days: days - d.getDate() + 1,
    };
  }
  getFinanceSnapshot() {
    const now = new Date();
    const currentKey = this.ctx.monthKeyFromDate(now);
    const own = new Set(
      this.ctx.db.transactions.filter((t) => this.ctx.done(t)).map((t) => t.date.slice(0, 7)),
    );
    const usable = (m) => m.used && (own.has(m.k) || m.state === 'yes');
    const r = this.ctx.months(3, false).filter(usable);
    if (!r.length) r.push(...this.ctx.months(1, true).filter(usable));
    for (let m of r)
      m.e -= sum(
        this.ctx.getTransactionsForMonth(m.k).filter((t) => t.loanId && t.installment === 0),
        (t) => cents(t.amount),
      );
    const n = r.length || 1;
    return {
      income:
        Money.centsMean(
          sum(r, (m) => m.i),
          n,
        ) / 100,
      expense:
        Money.centsMean(
          sum(r, (m) => m.e),
          n,
        ) / 100,
      balance: this.ctx.totalCash() / 100,
      hasData: !!r.length,
      debtMonthly: Money.total(this.ctx.getLoanSeries(now), (b) => b.monthlyAmount),
      months: r.length,
    };
  }
}
