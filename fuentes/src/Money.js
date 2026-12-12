// Importes en euros en el modelo histórico, céntimos en el libro de cuentas.
// Se redondea al céntimo más cercano. Los empates se alejan de cero.
const D = Decimal.clone({ precision: 36, rounding: Decimal.ROUND_HALF_UP });
class Money {
  static decimal(v) {
    return new D(v == null || v === '' ? 0 : v);
  }
  static round(v, places = 2) {
    return Money.decimal(v).toDecimalPlaces(places).toNumber();
  }
  static cents(v) {
    if (typeof v === 'number' && Number.isSafeInteger(v * 100) && Math.abs(v) < 1e12) return v * 100;
    const c = Money.round(Money.decimal(v).times(100), 0);
    return Number.isSafeInteger(c) ? c : NaN;
  }
  static add(...values) {
    return Money.round(values.reduce((a, b) => a.plus(b), new D(0)));
  }
  static divide(value, count, places = 2) {
    return Money.round(Money.decimal(value).div(count), places);
  }
  static total(rows, fn = (x) => x.amount) {
    let a = new D(0);
    for (const row of rows) a = a.plus(fn(row));
    return Money.round(a);
  }
  static centsMean(values, count) {
    return count ? Money.divide(values, count, 0) : 0;
  }
  static monthly(amount, extra, frequency) {
    return Money.divide(Money.decimal(amount).plus(extra || 0), frequency || 1, 12);
  }
}
class FinanceMath {
  // Resolución por bisección con capital y pagos expresados en la misma unidad.
  static rate(principal, payments) {
    const net = new D(principal),
      flows = payments.map((x) => new D(x));
    if (!net.gt(0) || !flows.length || flows.some((x) => !x.isFinite() || x.lt(0))) return null;
    const last = flows.at(-1),
      first = flows[0],
      n = flows.length;
    if (flows.reduce((s, x) => s.plus(x), new D(0)).lte(net)) return new D(0);
    const regular = flows.slice(0, -1).every((x) => x.eq(first));
    function above(r) {
      const f = r.plus(1);
      if (regular) {
        const discount = f.pow(-n);
        return first
          .times(new D(1).minus(discount))
          .div(r)
          .plus(last.minus(first).times(discount))
          .gt(net);
      }
      let v = new D(0);
      for (let i = n - 1; i >= 0; i--) v = v.plus(flows[i]).div(f);
      return v.gt(net);
    }
    let lo = new D(0),
      hi = new D(1);
    while (above(hi)) {
      hi = hi.times(2);
      if (!hi.isFinite()) return null;
    }
    for (let i = 0; i < 88; i++) {
      const m = lo.plus(hi).div(2);
      if (above(m)) lo = m;
      else hi = m;
    }
    return lo.plus(hi).div(2);
  }
  static computeAPR({ capital, fee = 0, payments, periodsPerYear = 12 }) {
    if (!(capital > 0 && periodsPerYear > 0)) return null;
    const rate = this.rate(new D(capital).minus(fee), payments);
    return rate === null ? null : Money.round(rate.plus(1).pow(periodsPerYear).minus(1).times(100), 12);
  }
  static impliedPeriodicRate(principal, payment, n) {
    if (!(principal > 0 && payment > 0 && Number.isInteger(n) && n > 0)) return null;
    return this.rate(principal, Array(n).fill(payment))?.toNumber() ?? null;
  }
  static annuity(principal, rate, n) {
    if (n < 1) return new D(0);
    const p = new D(principal),
      r = new D(rate);
    return r.lte(0) ? p.div(n) : p.times(r).div(new D(1).minus(r.plus(1).pow(-n)));
  }
  // Calcula en céntimos el capital vivo tras cada pago. El último absorbe el residuo.
  static quote(principal, rate, n) {
    let balance = new D(principal),
      r = new D(rate);
    const pay = this.annuity(principal, r, n).toDecimalPlaces(0);
    let total = new D(0),
      last = new D(0),
      count = 0;
    for (let i = 1; i <= n && balance.gt(0); i++) {
      const due = balance.times(r.plus(1)).toDecimalPlaces(0);
      last = i === n ? due : D.min(pay, due);
      total = total.plus(last);
      balance = due.minus(last);
      count = i;
    }
    return {
      regular: n === 1 ? last.toNumber() : pay.toNumber(),
      last: last.toNumber(),
      total: total.toNumber(),
      count,
    };
  }
}
class PeriodReport {
  static summarize(rows) {
    let income = 0,
      expense = 0,
      count = 0;
    for (const m of rows)
      if (m.used) {
        income += m.i;
        expense += m.e;
        count++;
      }
    return {
      count,
      income: Money.centsMean(income, count),
      expense: Money.centsMean(expense, count),
      balance: Money.centsMean(income - expense, count),
    };
  }
}

const cents = Money.cents;
const signed = (t) => cents(t.amount) * (t.type === 'income' ? 1 : -1);
const sum = (rows, fn) => rows.reduce((total, row) => total + fn(row), 0);
function shift(key, delta) {
  const index = Number(key.slice(0, 4)) * 12 + Number(key.slice(5)) - 1 + delta;
  const y = Math.floor(index / 12);
  return String(y).padStart(4, '0') + '-' + String(index - y * 12 + 1).padStart(2, '0');
}
