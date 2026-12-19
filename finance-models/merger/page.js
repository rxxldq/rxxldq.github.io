import { MERGER, MERGER_GRID, merger, mergerGrid } from '../model.js';
import { $, h, controls, drawing, table, dollars, number, percent, signedPercent, millions, times } from '../ui.js';
import { epsChart } from '../charts.js';

const state = { ...MERGER, year: '3' };
const sync = controls($('inputs'), state, [
  { key: 'premium', label: 'Offer premium', min: 0, max: 0.6, step: 0.01, format: value => percent(value, 0) },
  { key: 'stockShare', label: 'Paid in buyer shares', min: 0, max: 1, step: 0.05, format: value => percent(value, 0) },
  { key: 'synergies', label: 'Full yearly synergies', min: 0, max: 240, step: 10, format: millions },
  { key: 'debtRate', label: 'Interest on new debt', min: 0.03, max: 0.1, step: 0.0025, format: value => percent(value, 2) },
  { key: 'year', label: 'Show result for', options: [['1', 'Year 1'], ['2', 'Year 2'], ['3', 'Year 3']] },
], update);
const draw = drawing($('eps'), width => epsChart(width, merger(state).years));

// Build the heat map once, so keyboard focus survives an update.
const cells = MERGER_GRID.synergies.map(synergies => MERGER_GRID.stockShare.map(stockShare =>
  h('button', { type: 'button', onclick: () => { Object.assign(state, { synergies, stockShare }); update(); } })));
$('heat').append(h('table', { class: 'heat', 'aria-labelledby': 'heat-caption' },
  h('thead', {}, h('tr', {}, h('th', { class: 'corner', scope: 'col' }, 'Synergies'), MERGER_GRID.stockShare.map(value => h('th', { scope: 'col' }, percent(value, 0))))),
  h('tbody', {}, MERGER_GRID.synergies.map((value, r) => h('tr', {}, h('th', { scope: 'row' }, millions(value)), cells[r].map(cell => h('td', {}, cell)))))));

const word = value => (Math.abs(value) < 0.0005 ? 'EPS unchanged' : value > 0 ? 'accretive' : 'dilutive');
// Tint strength follows the size of the change, up to 15%. Text stays dark ink on every tint.
const tint = value => {
  const strength = Math.min(1, Math.abs(value) / 0.15);
  const [r, g, b] = value < 0 ? [240, 160, 104] : [104, 190, 178];
  const mix = channel => Math.round(250 - (250 - channel) * strength);
  return `rgb(${mix(r)} ${mix(g)} ${mix(b)})`;
};

function update() {
  sync();
  const result = merger(state);
  const index = Number(state.year) - 1;
  const year = result.years[index];
  $('figure').textContent = signedPercent(year.accretion);
  $('figure').className = `figure ${Math.abs(year.accretion) < 0.0005 ? '' : year.accretion > 0 ? 'up' : 'down'}`;
  $('verdict').textContent = `change in the buyer’s earnings per share in year ${state.year}: ${dollars(year.eps)} with the deal, ${dollars(year.standalone)} without it. `
    + (year.breakeven > 0 ? `The deal needs another ${millions(year.breakeven)} of pre-tax synergies that year to break even.` : `Pre-tax profit could be ${millions(-year.breakeven)} lower before the deal starts to reduce EPS.`);
  draw();

  $('heat-caption').textContent = `Change in year ${state.year} EPS. Columns: share of the price paid in buyer shares. Select a cell to use its inputs.`;
  mergerGrid(state, index).forEach((row, r) => row.forEach((value, c) => {
    const cell = cells[r][c];
    const synergies = MERGER_GRID.synergies[r], stockShare = MERGER_GRID.stockShare[c];
    cell.textContent = signedPercent(value);
    cell.style.backgroundColor = tint(value);
    cell.setAttribute('aria-pressed', String(synergies === state.synergies && stockShare === state.stockShare));
    cell.setAttribute('aria-label', `${signedPercent(value)}, ${word(value)}, with ${millions(synergies)} synergies and ${percent(stockShare, 0)} in shares`);
  }));

  $('funding').replaceChildren(
    table({ caption: 'Sources of funds', rows: [
      { label: 'New debt', cells: [millions(result.debt)] }, { label: 'New buyer shares', cells: [millions(result.stock)] },
      { label: 'Cash on hand', cells: [millions(result.cash)] }, { label: 'Total', cells: [millions(result.sources)], total: true }] }),
    table({ caption: 'Uses of funds', rows: [
      { label: `Target shares at ${dollars(result.offerPrice)}`, cells: [millions(result.purchasePrice)] },
      { label: 'Debt financing fees', cells: [millions(result.fees)] }, { label: 'Total', cells: [millions(result.uses)], total: true }] }));
  const pick = (label, get, options) => ({ label, cells: result.years.map(get), ...options });
  const repeat = (label, value) => pick(label, () => number(-value));
  $('bridge').replaceChildren(table({
    caption: '$ millions, except per share', head: ['', 'Year 1', 'Year 2', 'Year 3'],
    rows: [
      pick('Buyer net income', (_, i) => number(state.buyer.netIncome[i])),
      pick('Target net income', (_, i) => number(state.target.netIncome[i])),
      pick('Synergies reached', y => number(y.synergies)),
      repeat('Interest on new debt', result.interest),
      repeat('Interest lost on cash used', result.lostInterest),
      repeat('Amortisation of acquired intangibles', result.amortisation),
      repeat('Amortisation of financing fees', result.feeAmortisation),
      pick(`Tax on the five lines above, ${percent(state.tax, 0)}`, (y, i) => number(y.netIncome - state.buyer.netIncome[i] - state.target.netIncome[i]
        - (y.synergies - result.interest - result.lostInterest - result.amortisation - result.feeAmortisation))),
      pick('Combined net income', y => number(y.netIncome), { total: true }),
      pick('Shares, millions', () => number(result.shares, 1)),
      pick('Combined EPS', y => dollars(y.eps)),
      pick('Buyer EPS without the deal', y => dollars(y.standalone)),
      pick('Change', y => signedPercent(y.accretion), { total: true }),
    ],
  }));
  $('credit').textContent = `Debt goes from ${times(result.buyerLeverage)} to ${times(result.leverage)} year 1 EBITDA. Target shareholders end up with ${percent(result.targetOwnership)} of the combined company.`;
}

const { buyer, target } = MERGER;
const side = (label, pick) => ({ label, cells: [pick(buyer), pick(target)] });
$('fixed').replaceChildren(h('div', { class: 'pair' },
  table({ caption: 'Buyer and target. These stay the same when you move the inputs.', head: ['', 'Buyer', 'Target'], rows: [
    side('Share price', company => dollars(company.price)),
    side('Shares', company => `${number(company.shares)}m`),
    side('EBITDA', company => millions(company.ebitda)),
    side('Existing debt', company => millions(company.debt)),
  ] }),
  table({ caption: 'Deal terms. These stay the same when you move the inputs.', rows: [
    { label: 'Cash used (at most)', cells: [millions(MERGER.cashUsed)] },
    { label: 'Interest earned on that cash', cells: [percent(MERGER.cashYield)] },
    { label: 'Debt financing fee', cells: [percent(MERGER.feeRate)] },
    { label: 'Fee amortisation, years', cells: [number(MERGER.feeYears)] },
    { label: 'Share of price booked as intangibles', cells: [percent(MERGER.writeUpShare)] },
    { label: 'Intangibles amortisation, years', cells: [number(MERGER.writeUpYears)] },
    { label: 'Tax rate', cells: [percent(MERGER.tax)] },
  ] })));
update();
