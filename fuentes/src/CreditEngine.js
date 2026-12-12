class CreditEngine {
  constructor(context) {
    this.ctx = context;
  }
  computeAPR(input) {
    return FinanceMath.computeAPR(input);
  }
  impliedPeriodicRate(...args) {
    return FinanceMath.impliedPeriodicRate(...args);
  }
  annuityPayment(...args) {
    return FinanceMath.annuity(...args).toNumber();
  }
  buildNewLoanFinance(input, snapshot) {
    const monthly = Money.monthly(input.installmentAmount, input.extraPerInstallment, input.frequency);
    return {
      mode: 'new',
      income: snapshot.income,
      debtAfter: Money.add(snapshot.debtMonthly, monthly),
      expenseAfter: Money.add(snapshot.expense, monthly),
      cashAfter: Money.add(snapshot.balance, -(input.downPayment || 0), -(input.openingFee || 0)),
      hasBalance: snapshot.hasData,
    };
  }
  buildCapacityIndicators(finance) {
    const fmt = (value) => this.ctx.formatCurrency(value);
    const percent = (value) => `${value.toFixed(1)}%`;
    const isNew = finance.mode === 'new';
    const indicators = [];
    if (finance.income > 0) {
      const ratio = (finance.debtAfter / finance.income) * 100;
      indicators.push({
        id: 'ratio',
        label: 'Cuotas sobre ingresos',
        status: ratio <= 30 ? 'ok' : ratio <= 35 ? 'warn' : 'bad',
        short: `Esfuerzo ${ratio.toFixed(0)}%`,
        message: `${isNew ? 'Con esta deuda, tus cuotas de préstamos sumarían' : 'Tus cuotas de préstamos suman'} ${fmt(finance.debtAfter)} al mes, el ${percent(ratio)} de tus ingresos medios (${fmt(finance.income)}). Referencia orientativa: máximo 35%.`,
      });
      const margin = Money.add(finance.income, -finance.expenseAfter);
      const marginPct = (margin / finance.income) * 100;
      indicators.push({
        id: 'margin',
        label: 'Margen mensual',
        status: marginPct >= 10 ? 'ok' : marginPct >= 0 ? 'warn' : 'bad',
        short: `Margen ${fmt(margin)}`,
        message:
          margin >= 0
            ? `${isNew ? 'Tras la cuota' : 'Tras pagar tus gastos y cuotas'} te quedaría un margen de ${fmt(margin)} al mes (${percent(marginPct)} de tus ingresos).`
            : `${isNew ? 'Con esta cuota' : 'Con tus gastos actuales'} gastarías ${fmt(-margin)} más de lo que ingresas cada mes.`,
      });
    } else {
      indicators.push({
        id: 'ratio',
        label: 'Cuotas sobre ingresos',
        status: 'na',
        short: 'Sin ingresos',
        message: 'No hay ingresos registrados para calcular el esfuerzo.',
      });
      indicators.push({
        id: 'margin',
        label: 'Margen mensual',
        status: 'na',
        short: 'Sin ingresos',
        message: 'No hay ingresos registrados para calcular el margen.',
      });
    }
    if (finance.hasBalance && finance.expenseAfter > 0) {
      const months = Math.max(0, finance.cashAfter) / finance.expenseAfter;
      indicators.push({
        id: 'cushion',
        label: 'Colchón de ahorro',
        status: months >= 3 ? 'ok' : months >= 1 ? 'warn' : 'bad',
        short: `Colchón ${months.toFixed(1)} meses`,
        message:
          finance.cashAfter <= 0
            ? `${isNew ? 'Tras la entrada y la comisión' : 'Ahora'} no te quedarían ahorros para cubrir gastos.`
            : `${isNew ? 'Tras la entrada y la comisión, tus' : 'Tus'} ahorros cubrirían unos ${months.toFixed(1)} meses de gastos. Referencia: 3 o más.`,
      });
    } else {
      indicators.push({
        id: 'cushion',
        label: 'Colchón de ahorro',
        status: 'na',
        short: 'Sin datos',
        message: 'No hay datos suficientes para calcular tu colchón de ahorro.',
      });
    }
    return indicators;
  }
  evaluateFinancing(input, finance, { skip = [] } = {}) {
    const fmt = (value) => this.ctx.formatCurrency(value);
    const percent = (value) => `${value.toFixed(1)}%`;
    const types = this.ctx.getLoanTypes();
    const typeLabel = (types[input.type] || types.other).label.toLowerCase();
    const refApr = this.getReferenceRates().rates[input.type] ?? this.getReferenceRates().rates.other;
    const step = Number(input.frequency) || 1;
    const count = input.installments;
    const extra = Number(input.extraPerInstallment) || 0;
    const lastBase =
      input.lastInstallmentAmount > 0 ? input.lastInstallmentAmount : input.installmentAmount;
    const payments = Array.from({ length: count }, (_, index) =>
      Money.add(index === count - 1 ? lastBase : input.installmentAmount, extra),
    );
    const totalInstallments = Money.total(payments, (payment) => payment);
    const fee = Number(input.openingFee) || 0;
    const down = Number(input.downPayment) || 0;
    const computedApr = this.computeAPR({
      capital: input.capital,
      fee,
      payments,
      periodsPerYear: 12 / step,
    });
    const declaredApr = input.apr > 0 ? input.apr : null;
    const apr = declaredApr !== null ? declaredApr : computedApr;
    const aprSource = declaredApr !== null ? 'declared' : computedApr !== null ? 'computed' : null;
    const interest =
      input.capital > 0
        ? Math.max(0, Money.add(totalInstallments, -extra * count, -input.capital))
        : null;
    const monthly = Money.monthly(input.installmentAmount, extra, step);
    const years = (count * step) / 12;
    const na = (id, label, message) => ({ id, label, status: 'na', message });

    // --- Coste ---
    let aprRatio = null;
    let aprIndicator;
    if (apr === null) {
      aprIndicator = na(
        'apr',
        'TAE frente a la media',
        'Indica el importe a financiar o la TAE para poder compararla con la media.',
      );
    } else {
      aprRatio = refApr > 0 ? apr / refApr : 1;
      let message = `TAE ${percent(apr)}${aprSource === 'computed' ? ' (calculada con tus datos)' : ''} frente a una media orientativa del ${percent(refApr)} para ${typeLabel}. `;
      message +=
        aprRatio >= 2
          ? 'Es muy superior a la media: compara otras ofertas y consulta si podría considerarse abusivo.'
          : aprRatio > 1.3
            ? 'Está claramente por encima de la media.'
            : aprRatio > 1
              ? 'Algo por encima de la media.'
              : 'En línea con la media o por debajo.';
      if (declaredApr !== null && computedApr !== null && computedApr - declaredApr > 1) {
        message += ` Ojo: con las cuotas y comisiones indicadas, la TAE sale ${percent(computedApr)}, superior a la declarada; revisa los datos.`;
      }
      if (
        input.tin > 0 &&
        !(
          input.lastInstallmentAmount > 0 &&
          Math.abs(input.lastInstallmentAmount - input.installmentAmount) >
            input.installmentAmount * 0.01
        )
      ) {
        const periodic = this.impliedPeriodicRate(input.capital, input.installmentAmount, count);
        if (periodic !== null) {
          const impliedNominal = periodic * (12 / step) * 100;
          if (Math.abs(impliedNominal - input.tin) > 1) {
            message += ` Ojo: con ese importe, número de cuotas y cuota, el tipo implícito es ${percent(impliedNominal)}, distinto del TIN indicado (${percent(input.tin)}); revisa los datos.`;
          }
        }
      }
      aprIndicator = {
        id: 'apr',
        label: 'TAE frente a la media',
        status: aprRatio <= 1 ? 'ok' : aprRatio <= 1.3 ? 'warn' : 'bad',
        message,
      };
    }
    let feesIndicator;
    if (!(input.capital > 0)) {
      feesIndicator = na(
        'fees',
        'Comisiones y seguros',
        'Indica el importe a financiar para valorar las comisiones.',
      );
    } else {
      const feePct = (fee / input.capital) * 100;
      let status = feePct <= 1 ? 'ok' : feePct <= 3 ? 'warn' : 'bad';
      let message =
        fee > 0
          ? `Comisión de apertura de ${fmt(fee)} (${percent(feePct)} del importe).`
          : 'Sin comisión de apertura.';
      if (input.insuranceRequired === true) {
        if (status === 'ok') status = 'warn';
        message +=
          ' Hay un seguro vinculado obligatorio: comprueba que su coste está incluido en la TAE y compáralo con uno contratado por tu cuenta.';
      }
      feesIndicator = { id: 'fees', label: 'Comisiones y seguros', status, message };
    }
    let earlyIndicator;
    if (input.earlyFeePct === null || input.earlyFeePct === undefined) {
      earlyIndicator = na(
        'early',
        'Cancelación anticipada',
        'No se ha indicado la comisión por cancelación anticipada.',
      );
    } else if (input.type === 'mortgage') {
      earlyIndicator = {
        id: 'early',
        label: 'Cancelación anticipada',
        status: input.earlyFeePct <= 0.5 ? 'ok' : input.earlyFeePct <= 2 ? 'warn' : 'bad',
        message: `Comisión por cancelación anticipada del ${percent(input.earlyFeePct)}. En hipotecas el máximo depende de si el tipo es fijo o variable: compruébalo en tu FEIN.`,
      };
    } else {
      earlyIndicator = {
        id: 'early',
        label: 'Cancelación anticipada',
        status: input.earlyFeePct <= 1 ? 'ok' : 'bad',
        message: `Comisión por cancelación anticipada del ${percent(input.earlyFeePct)}. Orientación: en crédito al consumo el máximo legal habitual es el 1% (0,5% si queda menos de un año); verifícalo en tu contrato.`,
      };
    }

    // --- Estructura ---
    const termLimits = {
      personal: [5, 7],
      consumer: [3, 5],
      car: [6, 8],
      mortgage: [30, 35],
      student: [10, 15],
      other: [5, 8],
    };
    let termIndicator;
    if (input.type === 'credit_card' || !termLimits[input.type]) {
      termIndicator = na('term', 'Plazo', 'El plazo no se valora en tarjetas o créditos renovables.');
    } else {
      const [okLimit, warnLimit] = termLimits[input.type];
      termIndicator = {
        id: 'term',
        label: 'Plazo',
        status: years <= okLimit ? 'ok' : years <= warnLimit ? 'warn' : 'bad',
        message: `Plazo de ${years.toFixed(1)} años para ${typeLabel}; lo habitual es hasta ${okLimit}. Cuanto más largo, más intereses pagas.`,
      };
    }
    let downIndicator;
    if (!['mortgage', 'car', 'consumer'].includes(input.type) || !(input.capital > 0)) {
      downIndicator = na(
        'down',
        'Entrada',
        'La entrada se valora en hipotecas, vehículos y compras financiadas.',
      );
    } else {
      const price = input.capital + down;
      const downPct = (down / price) * 100;
      const status =
        input.type === 'mortgage'
          ? downPct >= 20
            ? 'ok'
            : downPct >= 10
              ? 'warn'
              : 'bad'
          : downPct >= 15
            ? 'ok'
            : 'warn';
      downIndicator = {
        id: 'down',
        label: 'Entrada',
        status,
        message: `Entrada del ${percent(downPct)} del precio (${fmt(down)} de ${fmt(price)}).${input.type === 'mortgage' ? ' Los bancos suelen financiar hasta el 80% del valor.' : ' Una entrada mayor reduce la cuota y los intereses.'}`,
      };
    }
    let balloonIndicator;
    if (
      input.lastInstallmentAmount > 0 &&
      input.installmentAmount > 0 &&
      input.lastInstallmentAmount > 2 * input.installmentAmount
    ) {
      const times = input.lastInstallmentAmount / input.installmentAmount;
      balloonIndicator = {
        id: 'balloon',
        label: 'Cuota final',
        status: times <= 5 ? 'warn' : 'bad',
        message: `La última cuota (${fmt(input.lastInstallmentAmount)}) es ${times.toFixed(1)} veces la normal: al final tendrás que pagarla de golpe o refinanciar.`,
      };
    } else {
      balloonIndicator = {
        id: 'balloon',
        label: 'Cuota final',
        status: 'ok',
        message: 'Cuotas regulares, sin cuota final elevada.',
      };
    }

    // --- Condiciones (lista de comprobación) ---
    let docsIndicators = [];
    if (input.checklist) {
      const items = [
        [
          'ine',
          input.type === 'mortgage'
            ? 'FEIN entregada con 10 días de antelación'
            : 'Información normalizada europea entregada',
        ],
        ['withdraw', 'Conocer el derecho de desistimiento'],
        ['insuranceOptional', 'Seguros vinculados opcionales'],
        ['authorized', 'Entidad autorizada por el Banco de España'],
      ];
      const missing = items.filter(([key]) => !input.checklist[key]).map(([, label]) => label);
      const confirmed = items.length - missing.length;
      docsIndicators = [
        {
          id: 'docs',
          label: 'Documentación y condiciones',
          status: confirmed === items.length ? 'ok' : confirmed >= 2 ? 'warn' : 'bad',
          message: missing.length
            ? `Sin confirmar: ${missing.join('; ')}.`
            : 'Documentación y condiciones confirmadas.',
        },
      ];
    }

    const capacityIndicators = this.buildCapacityIndicators(finance);
    const blocks = [
      {
        id: 'cost',
        name: 'Coste',
        weight: 0.35,
        indicators: [aprIndicator, feesIndicator, earlyIndicator],
      },
      { id: 'capacity', name: 'Capacidad de pago', weight: 0.35, indicators: capacityIndicators },
      {
        id: 'structure',
        name: 'Estructura',
        weight: 0.15,
        indicators: [termIndicator, downIndicator, balloonIndicator],
      },
      { id: 'conditions', name: 'Condiciones', weight: 0.15, indicators: docsIndicators },
    ].filter((block) => !skip.includes(block.id));

    const points = { ok: 100, warn: 55, bad: 15 };
    blocks.forEach((block) => {
      const scored = block.indicators.filter((indicator) => indicator.status !== 'na');
      block.score = scored.length
        ? scored.reduce((acc, indicator) => acc + points[indicator.status], 0) / scored.length
        : null;
      block.status =
        block.score === null ? 'na' : block.score >= 75 ? 'ok' : block.score >= 45 ? 'warn' : 'bad';
    });
    const scoredBlocks = blocks.filter((block) => block.score !== null);
    let score = null;
    if (scoredBlocks.length) {
      const weightSum = scoredBlocks.reduce((acc, block) => acc + block.weight, 0);
      score = scoredBlocks.reduce((acc, block) => acc + block.score * block.weight, 0) / weightSum;
      const ratioIndicator = capacityIndicators.find((indicator) => indicator.id === 'ratio');
      if (!skip.includes('capacity') && ratioIndicator && ratioIndicator.status === 'bad')
        score = Math.min(score, 55);
      if (aprRatio !== null && aprRatio >= 2) score = Math.min(score, 45);
      score = Math.round(score);
      // Sin ningún dato de coste (TAE o importe financiado) no tiene sentido puntuar la financiación.
      const costBlock = blocks.find((block) => block.id === 'cost');
      if (costBlock && costBlock.score === null) score = null;
    }
    const status = score === null ? 'na' : score >= 75 ? 'ok' : score >= 50 ? 'warn' : 'bad';
    const all = blocks
      .flatMap((block) => block.indicators)
      .filter((indicator) => indicator.status === 'bad' || indicator.status === 'warn');
    all.sort((a, b) => (a.status === 'bad' ? 0 : 1) - (b.status === 'bad' ? 0 : 1));
    return {
      score,
      status,
      blocks,
      reasons: all.slice(0, 3),
      numbers: {
        apr,
        aprSource,
        refApr,
        computedApr,
        monthly,
        interest,
        years,
        typeLabel,
        totalInstallments,
        totalPaid: Money.add(totalInstallments, fee, down),
      },
    };
  }
  getDefaultReferenceRates() {
    return {
      updated: '2026-10-01',
      rates: {
        personal: 10.1,
        consumer: 7.2,
        car: 7.2,
        mortgage: 3.2,
        credit_card: 18.3,
        student: 7.2,
        other: 10.1,
      },
    };
  }
  sanitizeReferenceRates(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const defaults = this.getDefaultReferenceRates();
    const rates = {};
    Object.keys(defaults.rates).forEach((type) => {
      const value = Number(raw.rates && raw.rates[type]);
      rates[type] =
        Number.isFinite(value) && value >= 0 && value <= 100 ? Money.round(value) : defaults.rates[type];
    });
    return {
      updated: isValidISODate(String(raw.updated ?? '')) ? raw.updated : defaults.updated,
      rates,
    };
  }
  getReferenceRates() {
    return (
      this.sanitizeReferenceRates(this.ctx.db.settings && this.ctx.db.settings.referenceRates) ||
      this.getDefaultReferenceRates()
    );
  }
}
