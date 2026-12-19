import { VALUATION, dcf, footballField, valuationGrid } from '../model.js';
import { $, h, controls, drawing, table, scrollTable, dollars, number, percent, times, millions } from '../ui.js';
import { footballChart } from '../charts.js';

const state = { ...VALUATION };
const usesGrowth = s => s.terminalMethod === 'growth';
const sync = controls($('inputs'), state, [
  { key: 'growth', label: 'Sales growth, year 1', min: 0, max: 0.2, step: 0.005, format: percent },
  { key: 'margin', label: 'EBITDA margin', min: 0.08, max: 0.2, step: 0.005, format: percent },
  { key: 'wacc', label: 'WACC', min: 0.07, max: 0.12, step: 0.0025, format: value => percent(value, 2) },
  { key: 'terminalMethod', label: 'Value after year 5 from', options: [['growth', 'Steady growth'], ['multiple', 'Exit multiple']] },
  { key: 'terminalGrowth', label: 'Growth after year 5', min: 0.01, max: 0.035, step: 0.0025, format: value => percent(value, 2), when: usesGrowth },
  { key: 'exitMultiple', label: 'Exit EV / EBITDA', min: 6, max: 16, step: 0.5, format: value => times(value), when: s => !usesGrowth(s) },
], update);
const draw = drawing($('football'), width => footballChart(width, footballField(state), state.price));

function update() {
  sync();
  const result = dcf(state);
  const gap = result.perShare / state.price - 1;
  $('figure').textContent = dollars(result.perShare);
  $('verdict').textContent = `per share from the cash flow model. That is ${percent(Math.abs(gap), 0)} ${gap < 0 ? 'below' : 'above'} the ${dollars(state.price, 0)} share price.`;
  draw();

  const grid = valuationGrid(state);
  const columnLabel = value => (grid.key === 'exitMultiple' ? times(value) : percent(value, 2));
  const caption = `Value per share. Columns: ${grid.key === 'exitMultiple' ? 'exit multiple' : 'growth after year 5'}. Rows: WACC. Shaded cells are above the ${dollars(state.price, 0)} share price.`;
  $('sensitivity').replaceChildren(scrollTable(caption,
    h('thead', {}, h('tr', {}, h('th', { class: 'corner', scope: 'col' }, 'WACC'), grid.columns.map(value => h('th', { scope: 'col' }, columnLabel(value))))),
    h('tbody', {}, grid.rows.map((wacc, r) => h('tr', {}, h('th', { scope: 'row' }, percent(wacc, 2)),
      grid.values[r].map((value, c) => h('td', { class: `${value > state.price ? 'above' : ''} ${r === 2 && c === 2 ? 'now' : ''}` }, dollars(value))))))));

  const row = (label, pick, options = {}) => ({ label, cells: result.years.map(year => pick(year)), ...options });
  $('cashflow').replaceChildren(table({
    caption: '$ millions', head: ['', ...result.years.map(year => `Year ${year.year}`)],
    rows: [
      row('Sales growth', year => percent(year.growth)),
      row('Sales', year => number(year.sales)),
      row('EBITDA', year => number(year.ebitda)),
      row('Depreciation and amortisation', year => number(-year.da)),
      row('EBIT', year => number(year.ebit)),
      row('Tax on EBIT', year => number(-year.tax)),
      row('Add back depreciation', year => number(year.da)),
      row('Capital expenditure', year => number(-year.capex)),
      row('Cash from working capital', year => number(year.nwcCash)),
      row('Free cash flow', year => number(year.fcf), { total: true }),
      row('Discount factor', year => number(year.discount, 3)),
      row('Present value', year => number(year.pv), { total: true }),
    ],
  }));
  $('bridge').replaceChildren(table({ caption: 'From cash flows to value per share', rows: [
    { label: 'Present value of years 1 to 5', cells: [millions(result.pvCashFlows)] },
    { label: 'Present value of later years', cells: [millions(result.pvTerminal)] },
    { label: 'Enterprise value', cells: [millions(result.enterpriseValue)], total: true },
    { label: 'Less debt', cells: [millions(-state.debt)] },
    { label: 'Plus cash', cells: [millions(state.cash)] },
    { label: 'Equity value', cells: [millions(result.equityValue)], total: true },
    { label: 'Shares', cells: [`${number(state.shares)}m`] },
  ] }));
  $('check').textContent = `${percent(result.terminalShare, 0)} of enterprise value comes from after year 5. ` + (usesGrowth(state)
    ? `The growth assumption is equal to an exit multiple of ${times(result.impliedMultiple)} EBITDA.`
    : `The exit multiple is equal to ${percent(result.impliedGrowth)} growth a year, forever.`);
}

const fixed = [
  ['Opening sales', millions(VALUATION.sales)],
  ['Sales growth, year 5', percent(VALUATION.finalGrowth)],
  ['Depreciation, % of sales', percent(VALUATION.da)],
  ['Capital expenditure, % of sales', percent(VALUATION.capex)],
  ['Working capital, % of sales', percent(VALUATION.nwc)],
  ['Tax rate', percent(VALUATION.tax)],
  ['Debt', millions(VALUATION.debt)],
  ['Interest rate on debt', percent(VALUATION.interestRate)],
  ['Cash', millions(VALUATION.cash)],
  ['Shares', `${number(VALUATION.shares)}m`],
  ['Share price', dollars(VALUATION.price)],
  ...Object.entries(VALUATION.comparables).map(([name, [low, high]]) => [`${name} range`, `${times(low)} to ${times(high)}`]),
];
$('fixed').replaceChildren(table({ caption: 'These stay the same when you move the inputs.', rows: fixed.map(([label, value]) => ({ label, cells: [value] })) }));
update();
