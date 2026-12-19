// Calculations for the three finance demos. No DOM access, so Node can test them.
// All figures are in $ millions unless a name says otherwise. Rates are decimals.

const sum = values => values.reduce((total, value) => total + value, 0);
const atYear = (value, index) => (Array.isArray(value) ? value[index] : value);

// ---------- Valuation ----------

export const VALUATION = {
  sales: 4000,
  growth: 0.12, // year 1; moves in equal steps to finalGrowth in year 5
  finalGrowth: 0.05,
  margin: 0.13,
  da: 0.035,
  capex: 0.05,
  nwc: -0.05,
  tax: 0.22,
  wacc: 0.085,
  terminalGrowth: 0.025,
  exitMultiple: 11,
  terminalMethod: 'growth',
  debt: 350,
  interestRate: 0.06,
  cash: 200,
  shares: 60,
  price: 92,
  yearLow: 71,
  yearHigh: 104,
  comparables: {
    'EV / EBITDA': [10, 14],
    'P / E': [17, 24],
    'EV / Sales': [1.2, 1.7],
  },
};

export function growthPath(first, last, years = 5) {
  return Array.from({ length: years }, (_, i) => first + ((last - first) * i) / (years - 1));
}

// Five-year discounted cash flow with year-end discounting.
export function dcf(input) {
  const growth = Array.isArray(input.growth) ? input.growth : growthPath(input.growth, input.finalGrowth);
  let previousSales = input.sales;
  let previousNwc = input.openingNwc ?? input.sales * atYear(input.nwc, 0);
  const years = growth.map((rate, i) => {
    const sales = previousSales * (1 + rate);
    const ebitda = sales * atYear(input.margin, i);
    const da = sales * atYear(input.da, i);
    const ebit = ebitda - da;
    const tax = ebit * atYear(input.tax, i);
    const capex = sales * atYear(input.capex, i);
    const nwc = sales * atYear(input.nwc, i);
    const nwcCash = previousNwc - nwc;
    const fcf = ebit - tax + da - capex + nwcCash;
    const discount = 1 / (1 + input.wacc) ** (i + 1);
    previousSales = sales;
    previousNwc = nwc;
    return { year: i + 1, growth: rate, sales, ebitda, da, ebit, tax, capex, nwcCash, fcf, discount, pv: fcf * discount };
  });
  const last = years.at(-1);
  const terminalValue = input.terminalMethod === 'multiple'
    ? last.ebitda * input.exitMultiple
    : (last.fcf * (1 + input.terminalGrowth)) / (input.wacc - input.terminalGrowth);
  const pvCashFlows = sum(years.map(year => year.pv));
  const pvTerminal = terminalValue * last.discount;
  const enterpriseValue = pvCashFlows + pvTerminal;
  const equityValue = enterpriseValue - input.debt - (input.minority ?? 0) + input.cash;
  return {
    years, terminalValue, pvCashFlows, pvTerminal, enterpriseValue, equityValue,
    perShare: equityValue / input.shares,
    terminalShare: pvTerminal / enterpriseValue,
    impliedMultiple: terminalValue / last.ebitda,
    impliedGrowth: (terminalValue * input.wacc - last.fcf) / (terminalValue + last.fcf),
  };
}

// Share-price ranges for the football field: one bar for each method.
export function footballField(input) {
  const ebitda = input.sales * input.margin;
  const netIncome = (ebitda - input.sales * input.da - input.debt * input.interestRate) * (1 - input.tax);
  const toShare = ev => (ev - input.debt + input.cash) / input.shares;
  const c = input.comparables;
  const dcfRange = [input.wacc + 0.01, input.wacc - 0.01].map(wacc => dcf({ ...input, wacc }).perShare);
  return [
    { method: 'DCF, WACC ±1 pt', range: dcfRange, primary: true },
    { method: 'EV / EBITDA', range: c['EV / EBITDA'].map(m => toShare(m * ebitda)) },
    { method: 'P / E', range: c['P / E'].map(m => (m * netIncome) / input.shares) },
    { method: 'EV / Sales', range: c['EV / Sales'].map(m => toShare(m * input.sales)) },
    { method: '52-week price', range: [input.yearLow, input.yearHigh] },
  ];
}

export function valuationGrid(input) {
  const key = input.terminalMethod === 'multiple' ? 'exitMultiple' : 'terminalGrowth';
  const step = key === 'exitMultiple' ? 1 : 0.005;
  const columns = [-2, -1, 0, 1, 2].map(n => input[key] + n * step);
  const rows = [-0.01, -0.005, 0, 0.005, 0.01].map(n => input.wacc + n);
  return { key, columns, rows, values: rows.map(wacc => columns.map(value => dcf({ ...input, wacc, [key]: value }).perShare)) };
}

// ---------- Merger ----------

export const MERGER = {
  premium: 0.25,
  stockShare: 0.3,
  synergies: 120,
  debtRate: 0.065,
  phase: [0.35, 0.7, 1],
  buyer: { price: 80, shares: 200, netIncome: [1000, 1050, 1100], ebitda: 2200, debt: 2600 },
  target: { price: 50, shares: 80, netIncome: [215, 240, 265], ebitda: 480, debt: 300 },
  cashUsed: 600,
  cashYield: 0.035,
  feeRate: 0.02,
  feeYears: 7,
  writeUpShare: 0.12,
  writeUpYears: 10,
  tax: 0.25,
};

export function merger(input) {
  const { buyer, target, tax } = input;
  const offerPrice = target.price * (1 + input.premium);
  const purchasePrice = offerPrice * target.shares;
  const stock = purchasePrice * input.stockShare;
  const cash = Math.min(input.cashUsed, purchasePrice - stock);
  // The financing fee is itself borrowed, so debt is grossed up by the fee rate.
  const debt = (purchasePrice - stock - cash) / (1 - input.feeRate);
  const fees = debt * input.feeRate;
  const newShares = stock / buyer.price;
  const shares = buyer.shares + newShares;
  const interest = debt * input.debtRate;
  const lostInterest = cash * input.cashYield;
  const amortisation = (purchasePrice * input.writeUpShare) / input.writeUpYears;
  const feeAmortisation = fees / input.feeYears;
  const years = input.phase.map((phase, i) => {
    const synergies = input.synergies * phase;
    const adjustments = synergies - interest - lostInterest - amortisation - feeAmortisation;
    const netIncome = buyer.netIncome[i] + target.netIncome[i] + adjustments * (1 - tax);
    const eps = netIncome / shares;
    const standalone = buyer.netIncome[i] / buyer.shares;
    return {
      year: i + 1, synergies, netIncome, eps, standalone,
      accretion: eps / standalone - 1,
      // Extra pre-tax synergies needed to leave EPS unchanged. Negative means there is a cushion.
      breakeven: ((standalone - eps) * shares) / (1 - tax),
    };
  });
  return {
    offerPrice, purchasePrice, stock, cash, debt, fees, newShares, shares, interest, lostInterest, amortisation, feeAmortisation, years,
    sources: stock + cash + debt,
    uses: purchasePrice + fees,
    targetOwnership: newShares / shares,
    // Year 1 synergies only, no debt repaid.
    leverage: (buyer.debt + target.debt + debt) / (buyer.ebitda + target.ebitda + years[0].synergies),
    buyerLeverage: buyer.debt / buyer.ebitda,
  };
}

export const MERGER_GRID = { stockShare: [0, 0.2, 0.4, 0.6, 0.8, 1], synergies: [0, 60, 120, 180, 240] };

export function mergerGrid(input, yearIndex) {
  return MERGER_GRID.synergies.map(synergies => MERGER_GRID.stockShare.map(stockShare =>
    merger({ ...input, synergies, stockShare }).years[yearIndex].accretion));
}

// ---------- Capital structure ----------

// Made-up rating table, best first. distress is the present value of distress costs as a multiple of EBIT.
export const RATINGS = [
  { name: 'AAA', coverage: 12, spread: 0.005, distress: 0 },
  { name: 'AA', coverage: 9, spread: 0.007, distress: 0.03 },
  { name: 'A', coverage: 6, spread: 0.01, distress: 0.08 },
  { name: 'BBB', coverage: 4, spread: 0.016, distress: 0.25 },
  { name: 'BB', coverage: 2.5, spread: 0.028, distress: 0.9 },
  { name: 'B', coverage: 1.5, spread: 0.045, distress: 2.2 },
  { name: 'CCC', coverage: -Infinity, spread: 0.08, distress: 4.5 },
];

export const CAPITAL = {
  debtToEquity: 0.2,
  riskFree: 0.04,
  riskPremium: 0.055,
  assetBeta: 0.8,
  tax: 0.3,
  ebit: 1000,
  reinvestment: 80, // capex and working capital beyond depreciation
  growth: 0.025,
  shieldYears: 5,
  shares: 400,
  ratings: RATINGS,
};

const annuity = (rate, years) => (1 - (1 + rate) ** -years) / rate;

// Interest depends on the rating and the rating depends on interest. Excel solved this loop by
// iterating; here we take the best rating whose own interest bill still earns that rating.
export function capitalStructure(input) {
  const { riskFree, tax, ebit, debtToEquity } = input;
  const unleveredCost = riskFree + input.assetBeta * input.riskPremium;
  const fcf = ebit * (1 - tax) - input.reinvestment;
  const unleveredValue = (fcf * (1 + input.growth)) / (unleveredCost - input.growth);
  const debtWeight = debtToEquity / (1 + debtToEquity);
  for (const rating of input.ratings) {
    const costOfDebt = riskFree + rating.spread;
    const shieldPerDebt = costOfDebt * tax * annuity(costOfDebt, input.shieldYears);
    const distress = debtToEquity === 0 ? 0 : rating.distress * ebit;
    const value = (unleveredValue - distress) / (1 - debtWeight * shieldPerDebt);
    const debt = value * debtWeight;
    const interest = debt * costOfDebt;
    const coverage = interest === 0 ? Infinity : ebit / interest;
    if (coverage < rating.coverage) continue;
    const equityBeta = input.assetBeta * (1 + (1 - tax) * debtToEquity);
    const costOfEquity = riskFree + equityBeta * input.riskPremium;
    const debtPart = debtWeight * costOfDebt * (1 - tax);
    const equityPart = (1 - debtWeight) * costOfEquity;
    return {
      debtToEquity, fcf, unleveredCost, unleveredValue, debtWeight, rating: rating.name, spread: rating.spread,
      costOfDebt, taxShield: debt * shieldPerDebt, distress, value, debt, equity: value - debt, interest, coverage,
      equityBeta, costOfEquity, debtPart, equityPart, wacc: debtPart + equityPart,
    };
  }
  throw new Error('The last rating must accept any interest coverage.');
}

export const CAPITAL_STEPS = Array.from({ length: 25 }, (_, i) => i / 20);

export function capitalCurve(input) {
  const points = CAPITAL_STEPS.map(debtToEquity => capitalStructure({ ...input, debtToEquity }));
  const best = points.reduce((a, b) => (b.value > a.value ? b : a));
  return { points, best };
}
