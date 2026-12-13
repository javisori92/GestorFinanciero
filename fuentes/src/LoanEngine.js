class LoanEngine {
  constructor(context) {
    this.ctx = context;
  }
  getLoanTypes() {
    return {
      personal: { label: 'Préstamo personal', icon: 'fa-hand-holding-dollar' },
      mortgage: { label: 'Hipoteca', icon: 'fa-house' },
      car: { label: 'Vehículo', icon: 'fa-car' },
      consumer: { label: 'Compra financiada', icon: 'fa-bag-shopping' },
      credit_card: { label: 'Tarjeta / crédito', icon: 'fa-credit-card' },
      student: { label: 'Estudios', icon: 'fa-graduation-cap' },
      other: { label: 'Otro', icon: 'fa-file-invoice-dollar' },
    };
  }
  getLoanFrequencies() {
    return { 1: 'Mensual', 2: 'Bimestral', 3: 'Trimestral', 6: 'Semestral', 12: 'Anual' };
  }
  sanitizeLoanRecord(source) {
    if (!source || typeof source !== 'object') throw new Error('no es válido.');
    const amountOf = (value, label, required = false) => {
      const number = Number(value === '' || value == null ? 0 : value);
      if (!Number.isFinite(number) || number < 0 || number > 1e9)
        throw new Error(`${label} no es válido.`);
      if (required && number <= 0) throw new Error(`${label} debe ser mayor que cero.`);
      return Money.round(number);
    };
    const percentOf = (value, label) => {
      const number = Number(value === '' || value == null ? 0 : value);
      if (!Number.isFinite(number) || number < 0 || number > 100)
        throw new Error(`${label} debe estar entre 0 y 100.`);
      return Money.round(number, 3);
    };
    const optionalDate = (value, label) => {
      const text = String(value ?? '');
      if (!text) return '';
      if (!isValidISODate(text)) throw new Error(`${label} no es válida.`);
      return text;
    };
    const name = String(source.name ?? '')
      .trim()
      .slice(0, 100);
    if (!name) throw new Error('falta el nombre.');
    const installments = Math.floor(Number(source.installments));
    if (!Number.isFinite(installments) || installments < 1 || installments > 600)
      throw new Error('el número de cuotas debe estar entre 1 y 600.');
    const firstPaymentDate = String(source.firstPaymentDate ?? '');
    if (!isValidISODate(firstPaymentDate)) throw new Error('la fecha de la primera cuota no es válida.');
    const frequency = [1, 2, 3, 6, 12].includes(Number(source.frequency)) ? Number(source.frequency) : 1;
    return {
      id: String(source.id ?? ''),
      name,
      lender: String(source.lender ?? '')
        .trim()
        .slice(0, 100),
      type: this.getLoanTypes()[source.type] ? source.type : 'other',
      category: String(source.category ?? ''),
      startDate: optionalDate(source.startDate, 'La fecha de inicio'),
      firstPaymentDate,
      frequency,
      installments,
      installmentAmount: amountOf(source.installmentAmount, 'El importe de la cuota', true),
      lastInstallmentAmount: amountOf(source.lastInstallmentAmount, 'El importe de la última cuota'),
      extraPerInstallment: amountOf(source.extraPerInstallment, 'El seguro u otros gastos por cuota'),
      principal: amountOf(source.principal, 'El capital solicitado'),
      totalAmount: amountOf(source.totalAmount, 'El importe total a devolver'),
      interestRate: percentOf(source.interestRate, 'El TIN'),
      apr: percentOf(source.apr, 'La TAE'),
      openingFee: amountOf(source.openingFee, 'La comisión de apertura'),
      downPayment: amountOf(source.downPayment, 'La entrada'),
      downPaymentDate: optionalDate(source.downPaymentDate, 'La fecha de la entrada'),
      registerDownPayment: source.registerDownPayment !== false,
      settledOn: optionalDate(source.settledOn, 'La fecha de liquidación'),
      settlementAmount: amountOf(source.settlementAmount, 'El importe de la liquidación'),
      settlementFee: amountOf(source.settlementFee, 'La comisión de liquidación'),
      registerSettlement: source.registerSettlement !== false,
      fromMonth: /^\d{4}-\d{2}$/.test(source.fromMonth)
        ? source.fromMonth
        : this.ctx.localDateInputValue().slice(0, 7),
      includePast: source.includePast !== false,
      cancelledOn: optionalDate(source.cancelledOn, 'La fecha de cancelación'),
      notes: String(source.notes ?? '').slice(0, 1000),
    };
  }
  resolveLoanAmounts(installments, amount, total, last) {
    let installmentAmount = Money.round(amount);
    let lastInstallmentAmount = Money.round(last);
    let note = '';
    if (!(installmentAmount > 0) && total > 0 && installments > 0) {
      const c = cents(total);
      const regular = Money.centsMean(c, installments);
      installmentAmount =
        (regular * (installments - 1) >= c ? Math.floor(c / installments) : regular) / 100;
    }
    if (installmentAmount > 0 && total > 0 && installments > 0 && !(lastInstallmentAmount > 0)) {
      const adjusted = Money.add(total, -new D(installmentAmount).times(installments - 1).toNumber());
      if (adjusted > 0 && Math.abs(adjusted - installmentAmount) > 0.004) {
        lastInstallmentAmount = adjusted;
        note = `La última cuota se ajusta a ${this.ctx.formatCurrency(adjusted)} para que el total coincida.`;
      }
    }
    return { installmentAmount, lastInstallmentAmount, note };
  }
  getLoanSchedule(loan) {
    const step = Number(loan.frequency) || 1;
    const extra = Number(loan.extraPerInstallment) || 0;
    const schedule = [];
    for (let number = 1; number <= loan.installments; number++) {
      const scheduled = this.ctx.localDateInputValue(
        this.ctx.addMonthsClamped(loan.firstPaymentDate, (number - 1) * step),
      );
      const early = this.ctx.db.plus?.early216?.['loan_' + loan.id + '_' + number];
      const date = early && early < scheduled && Planning.valid(early) ? early : scheduled;
      if ((loan.cancelledOn && date > loan.cancelledOn) || (loan.settledOn && date > loan.settledOn))
        continue;
      const isLast = number === loan.installments;
      const base =
        isLast && loan.lastInstallmentAmount > 0 ? loan.lastInstallmentAmount : loan.installmentAmount;
      schedule.push({
        number,
        date,
        ...(date !== scheduled ? { scheduled } : {}),
        amount: Money.add(base, extra),
      });
    }
    return schedule;
  }
  getLoanTransactions() {
    const loans = Array.isArray(this.ctx.db.loans) ? this.ctx.db.loans : [];
    const monthKey = this.ctx.monthKeyFromDate(new Date());
    const cache = this.ctx._loanTxCache;
    if (
      cache &&
      cache.ref === loans &&
      cache.version === (this.ctx.loansVersion || 0) &&
      cache.monthKey === monthKey
    )
      return cache.list;
    const monthStart = `${monthKey}-01`;
    const list = [];
    loans.forEach((loan) => {
      this.getLoanSchedule(loan).forEach((item) => {
        if (
          !item.scheduled &&
          !loan.includePast &&
          item.date < (loan.fromMonth ? loan.fromMonth + '-01' : monthStart)
        )
          return;
        list.push({
          id: `loan_${loan.id}_${item.number}`,
          loanId: loan.id,
          installment: item.number,
          concept: `${loan.name} · cuota ${item.number}/${loan.installments}`,
          amount: item.amount,
          type: 'expense',
          category: loan.category,
          date: item.date,
          recurrence: 'none',
          notes: item.scheduled
            ? 'Anticipada · vencimiento original ' + item.scheduled
            : loan.lender || '',
        });
      });
      if (loan.openingFee > 0) {
        const feeDate = loan.startDate || loan.firstPaymentDate;
        if (loan.includePast || feeDate >= (loan.fromMonth ? loan.fromMonth + '-01' : monthStart)) {
          list.push({
            id: `loan_${loan.id}_fee`,
            loanId: loan.id,
            installment: 0,
            concept: `${loan.name} · comisión de apertura`,
            amount: loan.openingFee,
            type: 'expense',
            category: loan.category,
            date: feeDate,
            recurrence: 'none',
            notes: loan.lender || '',
          });
        }
      }
      // La liquidación (y su comisión) son gastos puntuales en la fecha en que se cancela el préstamo.
      if (loan.settledOn && loan.registerSettlement !== false) {
        if (loan.settlementAmount > 0) {
          list.push({
            id: `loan_${loan.id}_settle`,
            loanId: loan.id,
            installment: 0,
            concept: `${loan.name} · liquidación`,
            amount: loan.settlementAmount,
            type: 'expense',
            category: loan.category,
            date: loan.settledOn,
            recurrence: 'none',
            notes: loan.lender || '',
          });
        }
        if (loan.settlementFee > 0) {
          list.push({
            id: `loan_${loan.id}_settlefee`,
            loanId: loan.id,
            installment: 0,
            concept: `${loan.name} · comisión por cancelación anticipada`,
            amount: loan.settlementFee,
            type: 'expense',
            category: loan.category,
            date: loan.settledOn,
            recurrence: 'none',
            notes: loan.lender || '',
          });
        }
      }
      // La entrada es un gasto puntual (no una cuota): no cuenta como gasto fijo ni en el peso de las cuotas.
      if (loan.downPayment > 0 && loan.registerDownPayment !== false) {
        list.push({
          id: `loan_${loan.id}_down`,
          loanId: loan.id,
          installment: 0,
          concept: `${loan.name} · entrada`,
          amount: loan.downPayment,
          type: 'expense',
          category: loan.category,
          date: loan.downPaymentDate || loan.startDate || loan.firstPaymentDate,
          recurrence: 'none',
          notes: loan.lender || '',
        });
      }
    });
    this.ctx._loanTxCache = { ref: loans, version: this.ctx.loansVersion || 0, monthKey, list };
    return list;
  }
  getLoanStats(loan, todayISO = this.ctx.localDateInputValue()) {
    const schedule = this.getLoanSchedule(loan);
    const paid = schedule.filter((item) => this.paid(loan, item, todayISO));
    const remaining = schedule.filter((item) => !this.paid(loan, item, todayISO));
    const sumOf = (list) => sum(list, (item) => cents(item.amount)) / 100;
    const extra = Number(loan.extraPerInstallment) || 0;
    const scheduledTotal = sumOf(schedule);
    let status = 'active';
    if (loan.settledOn && loan.settledOn <= todayISO) status = 'settled';
    else if (schedule.length === 0) status = 'cancelled';
    else if (!paid.length && schedule[0].date > todayISO) status = 'upcoming';
    else if (remaining.length === 0)
      status = schedule.length < loan.installments ? 'cancelled' : 'finished';
    return {
      schedule,
      paid,
      remaining,
      status,
      scheduledTotal,
      paidAmount: sumOf(paid),
      remainingAmount: sumOf(remaining),
      next: remaining[0] || null,
      lastDate: schedule.length ? schedule[schedule.length - 1].date : loan.firstPaymentDate,
      interest:
        loan.principal > 0
          ? Math.max(0, Money.add(scheduledTotal, -extra * schedule.length, -loan.principal))
          : null,
      progress: schedule.length ? paid.length / schedule.length : 0,
    };
  }
  getLoanTotal(loan) {
    const plan = this.getLoanSchedule({ ...loan, cancelledOn: '', settledOn: '' });
    const installmentsTotal = Money.total(plan, (item) => item.amount);
    const fee = Number(loan.openingFee) || 0;
    const extra = Number(loan.extraPerInstallment) || 0;
    const computed = Money.add(installmentsTotal, fee);
    const declared = Number(loan.totalAmount) || 0;
    const count = plan.length;
    const regular = count ? plan[0].amount : 0;
    const last = count ? plan[count - 1].amount : 0;
    let description =
      count > 1 && Math.abs(last - regular) > 0.004
        ? `${count - 1} cuotas de ${this.ctx.formatCurrency(regular)} + última de ${this.ctx.formatCurrency(last)}`
        : `${count} ${count === 1 ? 'cuota' : 'cuotas'} de ${this.ctx.formatCurrency(regular)}`;
    if (fee > 0) description += ` + ${this.ctx.formatCurrency(fee)} de comisión de apertura`;
    if (extra > 0)
      description += ` (cada cuota incluye ${this.ctx.formatCurrency(extra)} de seguro u otros gastos)`;
    const total = declared > 0 ? declared : computed;
    const downPayment = Number(loan.downPayment) || 0;
    return {
      total,
      source: declared > 0 ? 'declared' : 'computed',
      computed,
      declared,
      description,
      downPayment,
      totalCost: Money.add(total, downPayment),
    };
  }
  getLoanSettlement(loan, todayISO = this.ctx.localDateInputValue()) {
    if (!loan.settledOn) return null;
    const effective = this.getLoanSchedule({ ...loan, settledOn: '' });
    const sumOf = (list) => sum(list, (item) => cents(item.amount)) / 100;
    const avoided = effective.filter((item) => item.date > loan.settledOn);
    const paidPlan = effective.filter(
      (item) => item.date <= loan.settledOn && this.paid(loan, item, todayISO),
    );
    const amount = Number(loan.settlementAmount) || 0;
    const fee = Number(loan.settlementFee) || 0;
    const avoidedAmount = sumOf(avoided);
    return {
      date: loan.settledOn,
      done: loan.settledOn <= todayISO,
      amount,
      fee,
      avoidedCount: avoided.length,
      avoidedAmount,
      savings: Money.add(avoidedAmount, -amount, -fee),
      realCost: Money.add(loan.downPayment || 0, sumOf(paidPlan), loan.openingFee || 0, amount, fee),
    };
  }
  getLoanInstallmentsTotal(monthKey) {
    return Money.total(
      this.getLoanTransactions().filter((t) => t.installment > 0 && t.date.startsWith(monthKey)),
      (t) => t.amount,
    );
  }
  getLoanSeries(refDate) {
    const [refYear, refMonth] = this.ctx.monthKeyFromDate(refDate).split('-').map(Number);
    const refIndex = refYear * 12 + refMonth;
    const indexOf = (isoDate) => {
      const [y, m] = isoDate.slice(0, 7).split('-').map(Number);
      return y * 12 + m;
    };
    const series = [];
    (this.ctx.db.loans || []).forEach((loan) => {
      const schedule = this.getLoanSchedule(loan);
      if (!schedule.length) return;
      if (refIndex < indexOf(schedule[0].date) || refIndex > indexOf(schedule[schedule.length - 1].date))
        return;
      const step = Number(loan.frequency) || 1;
      const regular = Money.add(loan.installmentAmount, loan.extraPerInstallment || 0);
      const reference =
        schedule.find((item) => indexOf(item.date) === refIndex) ||
        schedule.filter((item) => indexOf(item.date) <= refIndex).pop() ||
        schedule[0];
      series.push({
        key: `loan:${loan.id}`,
        tx: { id: `loan_${loan.id}`, concept: loan.name, category: loan.category, type: 'expense' },
        type: 'expense',
        recurrence: 'monthly',
        amount: regular,
        monthlyAmount: Money.monthly(regular, 0, step),
        periodMonths: step,
        lastDate: reference.date,
        isLoan: true,
        loanId: loan.id,
      });
    });
    return series;
  }
  paid(l, i, d) {
    return (
      i.date <= d &&
      (this.ctx.db.plus?.paid['loan_' + l.id + '_' + i.number] ?? this.ctx.db.plus?.auto !== false)
    );
  }
}
