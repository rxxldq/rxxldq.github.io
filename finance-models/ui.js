const SVG = 'http://www.w3.org/2000/svg';

function build(node, attributes, children) {
  for (const [name, value] of Object.entries(attributes ?? {})) {
    if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else if (value !== undefined && value !== false) node.setAttribute(name, value === true ? '' : value);
  }
  node.append(...children.flat().filter(child => child !== null && child !== undefined));
  return node;
}
export const h = (tag, attributes, ...children) => build(document.createElement(tag), attributes, children);
export const s = (tag, attributes, ...children) => build(document.createElementNS(SVG, tag), attributes, children);
export const $ = id => document.getElementById(id);

const minus = text => text.replace('-', '−');
export const number = (value, digits = 0) => minus((Math.abs(value) < 0.5 / 10 ** digits ? 0 : value)
  .toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }));
export const percent = (value, digits = 1) => `${number(value * 100, digits)}%`;
export const signedPercent = value => (Number((value * 100).toFixed(1)) > 0 ? '+' : '') + percent(value);
export const dollars = (value, digits = 2) => (value < 0 ? '−' : '') + '$' + number(Math.abs(value), digits);
export const millions = value => `${dollars(value, 0)}m`;
export const times = (value, digits = 1) => (Number.isFinite(value) ? `${number(value, digits)}×` : 'n/a');

// Sliders and radio groups bound to one state object. Returns sync(), which pushes state back to the controls.
export function controls(form, state, fields, onChange) {
  const syncs = fields.map(field => {
    if (field.options) {
      const radios = field.options.map(([value, label]) => {
        const input = h('input', { type: 'radio', name: field.key, value, onchange: () => { state[field.key] = value; onChange(); } });
        return { value, input, node: h('label', {}, input, label) };
      });
      const node = h('fieldset', {}, h('legend', {}, field.label), h('div', { class: 'choice' }, radios.map(radio => radio.node)));
      form.append(node);
      return () => {
        radios.forEach(radio => { radio.input.checked = radio.value === state[field.key]; });
        node.hidden = field.when ? !field.when(state) : false;
      };
    }
    const output = h('output', { for: field.key, 'aria-live': 'off' });
    const input = h('input', {
      type: 'range', id: field.key, min: field.min, max: field.max, step: field.step,
      oninput: event => { state[field.key] = Number(event.target.value); onChange(); },
    });
    const node = h('div', { class: 'field' }, h('label', { for: field.key }, field.label, output), input);
    form.append(node);
    return () => {
      input.value = state[field.key];
      output.textContent = field.format(state[field.key]);
      input.setAttribute('aria-valuetext', output.textContent);
      node.hidden = field.when ? !field.when(state) : false;
    };
  });
  const defaults = { ...state };
  form.append(h('button', { type: 'button', class: 'plain', onclick: () => { Object.assign(state, defaults); onChange(); } }, 'Reset inputs'));
  form.addEventListener('submit', event => event.preventDefault());
  return () => syncs.forEach(sync => sync());
}

// Redraws a chart at its real pixel width, so labels keep their size on a phone.
export function drawing(container, draw) {
  let width = 0;
  const render = () => { if (width) container.replaceChildren(draw(width)); };
  new ResizeObserver(([entry]) => {
    const next = Math.floor(entry.contentRect.width);
    if (next !== width) { width = next; render(); }
  }).observe(container);
  return render;
}

export const scale = (from, to, start, end) => value => start + ((value - from) / (to - from)) * (end - start);

export function ticks(min, max, count) {
  const rough = (max - min) / count;
  const unit = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map(n => n * unit).find(n => n >= rough);
  const result = [];
  for (let value = Math.ceil(min / step) * step; value <= max + step / 1e6; value += step) result.push(value);
  return result;
}

// The caption stays outside the scrolling box, so it can wrap on a phone.
export function scrollTable(caption, ...parts) {
  return h('div', {}, h('p', { class: 'key' }, caption),
    h('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-label': caption }, h('table', { 'aria-label': caption }, parts)));
}

export function table({ caption, head, rows }) {
  return scrollTable(caption,
      head && h('thead', {}, h('tr', {}, head.map((cell, i) => h(i || cell ? 'th' : 'td', { scope: cell ? 'col' : undefined, class: i ? undefined : 'corner' }, cell)))),
      h('tbody', {}, rows.map(({ label, cells, total }) => h('tr', { class: total && 'total' },
        h('th', { scope: 'row' }, label), cells.map(cell => h('td', {}, cell))))));
}
