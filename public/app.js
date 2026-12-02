// Browser UI. All dynamic text is written with textContent, never innerHTML.
import {
  CITIES,
  CATEGORIES,
  LIMITS,
  parseState,
  parseStop,
  parseExpense,
  parsePackingItem,
  parseRate,
  sortStops,
  totalThb,
  thbToUsd,
  totalsByCategory,
  packingProgress,
} from './logic.js';

const STORAGE_KEY = 'thailand-trip-tracker.v1';

const $ = (id) => document.getElementById(id);

function load() {
  try {
    return parseState(localStorage.getItem(STORAGE_KEY));
  } catch {
    return parseState(null);
  }
}

let state = load();

function showStatus(message) {
  $('status').textContent = message;
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    showStatus('');
  } catch {
    showStatus('Could not save to this browser. Changes will be lost on reload.');
  }
}

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function removeButton(label, onClick) {
  const b = el('button', 'Remove', 'link');
  b.type = 'button';
  b.setAttribute('aria-label', `Remove ${label}`);
  b.addEventListener('click', onClick);
  return b;
}

const fmtThb = (n) => `฿${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtUsd = (n) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function renderStops() {
  const list = $('stop-list');
  list.replaceChildren();
  for (const s of sortStops(state.stops)) {
    const li = el('li');
    li.append(el('span', s.date, 'muted'), el('strong', s.city), el('span', s.activity));
    li.append(removeButton(`${s.city} ${s.date}`, () => {
      state.stops = state.stops.filter((x) => x.id !== s.id);
      save();
      render();
    }));
    list.append(li);
  }
  if (state.stops.length === 0) list.append(el('li', 'No stops yet.', 'muted'));
}

function renderExpenses() {
  const total = totalThb(state.expenses);
  $('totals').textContent =
    `Total: ${fmtThb(total)} (about ${fmtUsd(thbToUsd(total, state.rateThbPerUsd))} at ${state.rateThbPerUsd} THB/USD)`;

  const chips = $('category-totals');
  chips.replaceChildren();
  const byCat = totalsByCategory(state.expenses);
  for (const c of CATEGORIES) {
    if (byCat[c] > 0) chips.append(el('li', `${c}: ${fmtThb(byCat[c])}`));
  }

  const list = $('expense-list');
  list.replaceChildren();
  const sorted = [...state.expenses].sort((a, b) => b.date.localeCompare(a.date));
  for (const e of sorted) {
    const li = el('li');
    li.append(el('span', e.date, 'muted'), el('strong', e.label), el('span', e.category, 'muted'), el('span', fmtThb(e.amountThb)));
    li.append(removeButton(e.label, () => {
      state.expenses = state.expenses.filter((x) => x.id !== e.id);
      save();
      render();
    }));
    list.append(li);
  }
  if (sorted.length === 0) list.append(el('li', 'No expenses yet.', 'muted'));
}

function renderPacking() {
  const { packed, total } = packingProgress(state.packing);
  $('pack-progress').textContent = total === 0 ? '' : `${packed} of ${total} packed`;
  const list = $('pack-list');
  list.replaceChildren();
  for (const item of state.packing) {
    const li = el('li');
    const label = el('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = item.packed;
    box.addEventListener('change', () => {
      item.packed = box.checked;
      save();
      render();
    });
    label.append(box, el('span', ` ${item.name}`));
    li.append(label, removeButton(item.name, () => {
      state.packing = state.packing.filter((x) => x.id !== item.id);
      save();
      render();
    }));
    list.append(li);
  }
  if (state.packing.length === 0) list.append(el('li', 'Nothing on the list yet.', 'muted'));
}

function render() {
  renderStops();
  renderExpenses();
  renderPacking();
}

function fillSelect(id, values) {
  const select = $(id);
  for (const v of values) {
    const opt = document.createElement('option');
    opt.value = v;
    opt.textContent = v;
    select.append(opt);
  }
}

function addTo(listName, item, parse, formEl) {
  const parsed = parse(item);
  if (!parsed) {
    showStatus('Please check the values you entered.');
    return;
  }
  if (state[listName].length >= LIMITS.maxItems) {
    showStatus(`Limit of ${LIMITS.maxItems} entries reached.`);
    return;
  }
  state[listName].push(parsed);
  save();
  render();
  formEl.reset();
}

function init() {
  fillSelect('city-select', CITIES);
  fillSelect('category-select', CATEGORIES);

  const rateForm = $('rate-form');
  rateForm.elements.rate.value = state.rateThbPerUsd;
  $('notes').value = state.notes;

  $('stop-form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget;
    addTo('stops', {
      id: crypto.randomUUID(),
      date: f.elements.date.value,
      city: f.elements.city.value,
      activity: f.elements.activity.value,
    }, parseStop, f);
  });

  $('expense-form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget;
    addTo('expenses', {
      id: crypto.randomUUID(),
      date: f.elements.date.value,
      label: f.elements.label.value,
      category: f.elements.category.value,
      amountThb: f.elements.amount.value,
    }, parseExpense, f);
  });

  $('pack-form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget;
    addTo('packing', { id: crypto.randomUUID(), name: f.elements.name.value, packed: false }, parsePackingItem, f);
  });

  rateForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const rate = parseRate(rateForm.elements.rate.value);
    if (rate === null) {
      showStatus('Rate must be between 1 and 1000.');
      return;
    }
    state.rateThbPerUsd = rate;
    save();
    render();
  });

  $('notes').addEventListener('input', (ev) => {
    state.notes = ev.currentTarget.value.slice(0, LIMITS.notes);
    save();
  });

  render();
}

init();
