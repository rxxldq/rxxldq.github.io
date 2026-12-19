import { s, scale, ticks, dollars, number } from './ui.js';

const line = (x1, y1, x2, y2, attributes) => s('line', { x1, y1, x2, y2, ...attributes });

export function footballChart(width, bars, price) {
  const narrow = width < 560;
  const left = narrow ? 0 : 138;
  const rowHeight = narrow ? 62 : 46;
  const top = 34;
  const values = bars.flatMap(bar => bar.range).concat(price);
  const low = Math.min(...values), high = Math.max(...values);
  const x = scale(low, high, left + 46, width - 46);
  const height = top + bars.length * rowHeight + 6;
  const anchor = x(price) < left + 90 ? 'start' : x(price) > width - 90 ? 'end' : 'middle';
  return s('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': `Value per share by method. ${bars.map(bar => `${bar.method}: ${dollars(bar.range[0], 0)} to ${dollars(bar.range[1], 0)}`).join('. ')}. Share price ${dollars(price, 0)}.` },
    s('text', { x: x(price), y: 16, 'text-anchor': anchor, class: 'strong' }, `Share price ${dollars(price, 0)}`),
    line(x(price), 24, x(price), height, { stroke: 'var(--ink)', 'stroke-width': 1.5, 'stroke-dasharray': '4 4' }),
    bars.map((bar, i) => {
      const y = top + i * rowHeight + (narrow ? 28 : 10);
      const [from, to] = bar.range.map(x);
      const labelY = narrow ? y - 8 : y + 17;
      return s('g', {},
        s('text', { x: 0, y: labelY, class: bar.primary ? 'strong' : undefined, stroke: 'var(--sheet)', 'stroke-width': 4, 'paint-order': 'stroke' }, bar.method),
        s('rect', { x: from, y, width: Math.max(2, to - from), height: 22, rx: 2, fill: bar.primary ? 'var(--up)' : 'var(--bar)' }),
        s('text', { x: from - 7, y: y + 17, 'text-anchor': 'end' }, dollars(bar.range[0], 0)),
        s('text', { x: to + 7, y: y + 17 }, dollars(bar.range[1], 0)));
    }));
}

export function epsChart(width, years) {
  const height = 210, base = 176, slot = width / years.length;
  const y = scale(0, Math.max(...years.flatMap(year => [year.eps, year.standalone])), 0, 136);
  const bar = Math.min(66, slot / 2 - 10);
  return s('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': `Earnings per share. ${years.map(year => `Year ${year.year}: buyer alone ${dollars(year.standalone)}, combined ${dollars(year.eps)}`).join('. ')}.` },
    years.map((year, i) => {
      const middle = slot * (i + 0.5);
      const one = (value, x, fill) => [
        s('rect', { x, y: base - y(value), width: bar, height: y(value), fill, rx: 2 }),
        s('text', { x: x + bar / 2, y: base - y(value) - 8, 'text-anchor': 'middle' }, dollars(value))];
      return s('g', {}, one(year.standalone, middle - bar - 1, 'var(--bar)'), one(year.eps, middle + 1, 'var(--up)'),
        s('text', { x: middle, y: base + 24, 'text-anchor': 'middle' }, `Year ${year.year}`));
    }),
    line(0, base, width, base, { stroke: 'var(--ink)' }));
}

// Firm value against debt-to-equity. onPick makes the plot area draggable.
export function valueCurve(width, { points, best }, current, onPick) {
  const height = 330, left = 62, right = width - 14, top = 46, bottom = 268;
  const values = points.map(point => point.value);
  const padding = (Math.max(...values) - Math.min(...values)) * 0.06 || 1;
  const lowest = Math.min(...values) - padding * 2.5, highest = Math.max(...values) + padding;
  const maxX = points.at(-1).debtToEquity;
  const x = scale(0, maxX, left, right), y = scale(lowest, highest, bottom, top);
  const half = points[1].debtToEquity / 2;
  const bands = [];
  for (const point of points) {
    if (bands.at(-1)?.rating === point.rating) bands.at(-1).to = point.debtToEquity;
    else bands.push({ rating: point.rating, from: point.debtToEquity, to: point.debtToEquity });
  }
  const bestAnchor = x(best.debtToEquity) > width - 150 ? 'end' : x(best.debtToEquity) < left + 80 ? 'start' : 'middle';
  const svg = s('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', class: onPick && 'scrub', 'aria-label': `Firm value by debt-to-equity ratio. Highest tested value ${dollars(best.value, 0)} million at ${number(best.debtToEquity, 2)}. Current value ${dollars(current.value, 0)} million at ${number(current.debtToEquity, 2)}.` },
    bands.map((band, i) => {
      const from = Math.max(left, x(band.from - half)), to = Math.min(right, x(band.to + half));
      return s('g', {},
        s('rect', { x: from, y: top, width: to - from, height: bottom - top, fill: i % 2 ? '#ffffff' : '#eff3f5' }));
    }),
    ticks(lowest, highest, 4).map(value => s('g', {},
      line(left, y(value), right, y(value), { stroke: 'var(--rule)' }),
      s('text', { x: left - 8, y: y(value) + 5, 'text-anchor': 'end', class: 'quiet' }, number(value)))),
    bands.map(band => {
      const from = Math.max(left, x(band.from - half)), to = Math.min(right, x(band.to + half));
      return to - from > 34 ? s('text', { x: (from + to) / 2, y: bottom - 9, 'text-anchor': 'middle', class: 'quiet', stroke: '#fff', 'stroke-width': 4, 'paint-order': 'stroke' }, band.rating) : null;
    }),
    s('polyline', { points: points.map(point => `${x(point.debtToEquity)},${y(point.value)}`).join(' '), fill: 'none', stroke: 'var(--up)', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }),
    s('circle', { cx: x(best.debtToEquity), cy: y(best.value), r: 5, fill: 'var(--up)', stroke: '#fff', 'stroke-width': 2 }),
    s('text', { x: x(best.debtToEquity), y: 20, 'text-anchor': bestAnchor, class: 'strong' }, `Highest at ${number(best.debtToEquity, 2)}`),
    line(x(best.debtToEquity), 27, x(best.debtToEquity), y(best.value) - 8, { stroke: 'var(--up)' }),
    ticks(0, maxX, width < 500 ? 3 : 6).map(value => s('text', { x: x(value), y: bottom + 22, 'text-anchor': 'middle', class: 'quiet' }, number(value, 2))),
    s('text', { x: (left + right) / 2, y: height - 14, 'text-anchor': 'middle', class: 'quiet' }, 'Debt-to-equity ratio, market values'),
    onPick && [
      line(x(current.debtToEquity), top, x(current.debtToEquity), bottom, { stroke: 'var(--input)', 'stroke-width': 1.5 }),
      s('circle', { cx: x(current.debtToEquity), cy: y(current.value), r: 8, fill: 'var(--input)', stroke: '#fff', 'stroke-width': 2 })]);
  if (onPick) svg.pick = clientX => {
    const box = svg.getBoundingClientRect();
    const raw = ((clientX - box.left) * (width / box.width) - left) / (right - left) * maxX;
    const step = points[1].debtToEquity;
    onPick(Math.round(Math.min(maxX, Math.max(0, raw)) / step) * step);
  };
  return svg;
}

export function waccBar(width, result) {
  const full = result.wacc, unit = (width - 2) / full;
  const debt = result.debtPart * unit;
  const pct = value => `${number(value * 100, 2)}%`;
  return s('svg', { viewBox: `0 0 ${width} 82`, role: 'img', 'aria-label': `Debt contributes ${pct(result.debtPart)} and equity ${pct(result.equityPart)} to the ${pct(full)} WACC.` },
    s('rect', { x: 0, y: 28, width: debt, height: 26, fill: 'var(--down)' }),
    s('rect', { x: debt ? debt + 2 : 0, y: 28, width: result.equityPart * unit, height: 26, fill: 'var(--bar)' }),
    s('text', { x: 0, y: 19 }, `Debt ${pct(result.debtPart)}`),
    s('text', { x: width, y: 74, 'text-anchor': 'end' }, `Equity ${pct(result.equityPart)}`));
}
