import { CAPITAL, CAPITAL_STEPS, RATINGS, capitalCurve, capitalStructure } from '../model.js';
import { $, h, controls, drawing, table, scrollTable, number, percent, millions, times } from '../ui.js';
import { valueCurve, waccBar } from '../charts.js';

const state = { ...CAPITAL };
let curve, current;
const exact = value => percent(value, 2);
const sync = controls($('inputs'), state, [
  { key: 'debtToEquity', label: 'Debt-to-equity ratio', min: 0, max: CAPITAL_STEPS.at(-1), step: 0.05, format: value => number(value, 2) },
  { key: 'riskFree', label: 'Risk-free rate', min: 0.02, max: 0.06, step: 0.0025, format: exact },
  { key: 'riskPremium', label: 'Market risk premium', min: 0.04, max: 0.07, step: 0.0025, format: exact },
  { key: 'assetBeta', label: 'Unlevered beta', min: 0.6, max: 1.2, step: 0.05, format: value => number(value, 2) },
  { key: 'tax', label: 'Tax rate', min: 0, max: 0.35, step: 0.01, format: value => percent(value, 0) },
], update);
const setRatio = value => { state.debtToEquity = Number(value.toFixed(2)); update(); };
const drawCurve = drawing($('curve'), width => valueCurve(width, curve, current, setRatio));
const drawWacc = drawing($('wacc'), width => waccBar(width, current));
$('best').addEventListener('click', () => setRatio(curve.best.debtToEquity));

// Listeners sit on the container because each update replaces the SVG inside it.
const pickAt = event => $('curve').firstElementChild?.pick(event.clientX);
let dragging = false;
$('curve').addEventListener('pointerdown', event => { dragging = true; $('curve').setPointerCapture(event.pointerId); pickAt(event); });
$('curve').addEventListener('pointermove', event => { if (dragging) pickAt(event); });
for (const type of ['pointerup', 'pointercancel']) $('curve').addEventListener(type, () => { dragging = false; });

function update() {
  curve = capitalCurve(state);
  current = capitalStructure(state);
  sync();
  const gap = curve.best.value - current.value;
  $('figure').textContent = millions(current.value);
  $('verdict').textContent = `firm value with a debt-to-equity ratio of ${number(state.debtToEquity, 2)} and an implied ${current.rating} rating. `
    + (gap < 0.5 ? 'This is the highest value tested.' : `The highest value tested is ${millions(gap)} more, at ${number(curve.best.debtToEquity, 2)}.`);
  $('best').disabled = gap < 0.5;
  drawCurve();
  drawWacc();
  $('wacc-title').textContent = `WACC is ${exact(current.wacc)}`;
  $('costs').replaceChildren(
    table({ caption: 'Cost of debt', rows: [
      { label: 'EBIT ÷ interest', cells: [times(current.coverage)] }, { label: 'Implied rating', cells: [current.rating] },
      { label: 'Risk-free rate + spread', cells: [`${exact(state.riskFree)} + ${exact(current.spread)}`] },
      { label: 'Cost of debt', cells: [exact(current.costOfDebt)] },
      { label: 'After tax', cells: [exact(current.costOfDebt * (1 - state.tax))], total: true }, { label: 'Weight', cells: [percent(current.debtWeight)] }] }),
    table({ caption: 'Cost of equity', rows: [
      { label: 'Unlevered beta', cells: [number(state.assetBeta, 2)] }, { label: 'Beta with this debt', cells: [number(current.equityBeta, 2)] },
      { label: 'Market risk premium', cells: [exact(state.riskPremium)] },
      { label: 'Cost of equity', cells: [exact(current.costOfEquity)], total: true }, { label: 'Weight', cells: [percent(1 - current.debtWeight)] }] }),
    table({ caption: 'Firm value', rows: [
      { label: 'Value without debt', cells: [millions(current.unleveredValue)] }, { label: 'Plus tax saved on interest', cells: [millions(current.taxShield)] },
      { label: 'Less expected distress cost', cells: [millions(-current.distress)] }, { label: 'Firm value', cells: [millions(current.value)], total: true },
      { label: 'Debt', cells: [millions(current.debt)] }, { label: 'Equity', cells: [millions(current.equity)] }] }));
  $('ratings').replaceChildren(scrollTable('Made-up rating table. The outlined row applies now.',
    h('thead', {}, h('tr', {}, ['Rating', 'EBIT ÷ interest, at least', 'Spread', 'Distress cost ÷ EBIT'].map((label, i) => h('th', { scope: 'col', class: i ? undefined : 'corner' }, label)))),
    h('tbody', {}, RATINGS.map(rating => {
      const now = rating.name === current.rating ? 'now' : undefined;
      return h('tr', { 'aria-current': now && 'true' }, h('th', { scope: 'row', class: now }, rating.name),
        [Number.isFinite(rating.coverage) ? times(rating.coverage) : `below ${times(RATINGS.at(-2).coverage)}`, exact(rating.spread), times(rating.distress, 2)].map(cell => h('td', { class: now }, cell)));
    }))));
}

$('fixed').replaceChildren(table({ caption: 'These stay the same when you move the inputs.', rows: [
  { label: 'EBIT', cells: [millions(CAPITAL.ebit)] },
  { label: 'Reinvestment each year', cells: [millions(CAPITAL.reinvestment)] },
  { label: 'Long-run growth', cells: [percent(CAPITAL.growth)] },
  { label: 'Years of tax saving counted', cells: [number(CAPITAL.shieldYears)] },
] }));
update();
