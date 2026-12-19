// Run with: node --test scripts/test_finance_models.js
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const load = () => import(pathToFileURL(path.join(__dirname, '../finance-models/model.js')).href);
const near = (actual, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} should be within ${tolerance} of ${expected}`);

test('DCF matches a one-year case worked out by hand', async () => {
  const { dcf } = await load();
  // Sales 110, EBITDA 22, D&A 2, EBIT 20, tax 5, capex 4, working capital 11 - 10 = 1 of cash used. FCF = 12.
  const result = dcf({
    sales: 100, growth: [0.1], margin: 0.2, da: 2 / 110, capex: 4 / 110, nwc: 0.1, tax: 0.25,
    wacc: 0.1, terminalGrowth: 0.02, terminalMethod: 'growth', debt: 20, cash: 5, shares: 10,
  });
  near(result.years[0].fcf, 12);
  near(result.terminalValue, (12 * 1.02) / 0.08);
  near(result.enterpriseValue, (12 + 153) / 1.1);
  near(result.perShare, (150 - 15) / 10);
});

test('The two terminal value methods agree when each uses the other one\'s implied input', async () => {
  const { dcf, VALUATION } = await load();
  const byGrowth = dcf(VALUATION);
  const byMultiple = dcf({ ...VALUATION, terminalMethod: 'multiple', exitMultiple: byGrowth.impliedMultiple });
  near(byMultiple.perShare, byGrowth.perShare);
  near(byMultiple.impliedGrowth, VALUATION.terminalGrowth);
});

test('Every valuation input on the page gives a finite value that moves the right way', async () => {
  const { dcf, footballField, valuationGrid, VALUATION } = await load();
  for (const wacc of [0.07, 0.12]) for (const terminalGrowth of [0.01, 0.035]) for (const margin of [0.08, 0.2]) {
    const input = { ...VALUATION, wacc, terminalGrowth, margin };
    assert.ok(dcf(input).perShare > 0);
    assert.ok(valuationGrid(input).values.flat().every(Number.isFinite));
    for (const { range } of footballField(input)) assert.ok(range[0] < range[1]);
  }
  assert.ok(dcf({ ...VALUATION, wacc: 0.1 }).perShare < dcf(VALUATION).perShare);
  assert.ok(dcf({ ...VALUATION, margin: 0.15 }).perShare > dcf(VALUATION).perShare);
});

test('Merger matches an all-share deal worked out by hand', async () => {
  const { merger } = await load();
  const result = merger({
    premium: 0.2, stockShare: 1, synergies: 40, debtRate: 0.06, phase: [0.5], cashUsed: 500, cashYield: 0.03,
    feeRate: 0.02, feeYears: 5, writeUpShare: 0, writeUpYears: 10, tax: 0.25,
    buyer: { price: 50, shares: 100, netIncome: [300], ebitda: 600, debt: 600 },
    target: { price: 10, shares: 50, netIncome: [30], ebitda: 60, debt: 60 },
  });
  // Price 12 x 50 = 600, so 12 new shares. Net income 300 + 30 + 20 x 0.75 = 345.
  near(result.newShares, 12);
  near(result.debt, 0);
  near(result.cash, 0);
  near(result.years[0].eps, 345 / 112);
  near(result.years[0].accretion, 345 / 112 / 3 - 1);
});

test('Merger funding balances and break-even synergies bring the change to zero', async () => {
  const { merger, MERGER } = await load();
  for (const stockShare of [0, 0.3, 0.85, 1]) for (const premium of [0, 0.6]) {
    const input = { ...MERGER, stockShare, premium };
    const result = merger(input);
    near(result.sources, result.uses);
    result.years.forEach((year, i) => {
      const synergies = input.synergies + year.breakeven / input.phase[i];
      near(merger({ ...input, synergies }).years[i].accretion, 0, 1e-12);
    });
  }
});

test('Each capital structure point satisfies its own circular definitions', async () => {
  const { capitalCurve, CAPITAL, RATINGS } = await load();
  for (const tax of [0, 0.35]) for (const riskFree of [0.02, 0.06]) for (const assetBeta of [0.6, 1.2]) {
    for (const point of capitalCurve({ ...CAPITAL, tax, riskFree, assetBeta }).points) {
      const row = RATINGS.findIndex(rating => rating.name === point.rating);
      assert.ok(point.coverage >= RATINGS[row].coverage);
      if (row) assert.ok(point.coverage < RATINGS[row - 1].coverage);
      near(point.value, point.unleveredValue + point.taxShield - point.distress);
      near(point.debt, point.debtToEquity * point.equity);
      near(point.interest, point.debt * point.costOfDebt);
      near(point.wacc, point.debtPart + point.equityPart);
    }
  }
});

test('P / E range uses net income after interest, worked by hand', async () => {
  const { footballField } = await load();
  // EBITDA 200, D&A 50, EBIT 150, interest 100 x 6% = 6, pre-tax 144, tax 25% leaves 108.
  const field = footballField({
    sales: 1000, growth: 0.05, finalGrowth: 0.05, margin: 0.2, da: 0.05, capex: 0.05, nwc: 0, tax: 0.25, wacc: 0.09,
    terminalGrowth: 0.02, terminalMethod: 'growth', debt: 100, interestRate: 0.06, cash: 0, shares: 10, yearLow: 1, yearHigh: 2,
    comparables: { 'EV / EBITDA': [8, 10], 'P / E': [10, 20], 'EV / Sales': [1, 2] },
  });
  const pe = field.find(bar => bar.method === 'P / E').range;
  near(pe[0], (10 * 108) / 10);
  near(pe[1], (20 * 108) / 10);
});

test('Higher tax lowers the unlevered value', async () => {
  const { capitalStructure, CAPITAL } = await load();
  const low = capitalStructure({ ...CAPITAL, tax: 0, debtToEquity: 0 });
  const high = capitalStructure({ ...CAPITAL, tax: 0.35, debtToEquity: 0 });
  assert.ok(high.unleveredValue < low.unleveredValue);
  near(capitalStructure(CAPITAL).fcf, 620);
});

test('With no tax, debt adds no value', async () => {
  const { capitalCurve, CAPITAL } = await load();
  assert.equal(capitalCurve({ ...CAPITAL, tax: 0 }).best.debtToEquity, 0);
});
