// Pure validation and calculation logic. Shared by the browser UI and the tests.
// Every value read from the form or from localStorage passes through these
// functions, which return a clean object or null (fail closed).

export const LIMITS = Object.freeze({
  text: 120,
  notes: 1000,
  maxItems: 500,
  maxAmountThb: 100_000_000,
});

export const CITIES = Object.freeze([
  'Bangkok',
  'Chiang Mai',
  'Chiang Rai',
  'Pai',
  'Phuket',
  'Krabi',
  'Koh Samui',
  'Koh Phangan',
  'Koh Tao',
  'Ayutthaya',
  'Pattaya',
  'Hua Hin',
  'Other',
]);

export const CATEGORIES = Object.freeze([
  'Food',
  'Transport',
  'Lodging',
  'Activities',
  'Shopping',
  'Other',
]);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[0-9a-f-]{36}$/;

export function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function cleanText(value, max) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > max) return null;
  return trimmed;
}

function cleanId(value) {
  return typeof value === 'string' && ID_RE.test(value) ? value : null;
}

export function parseStop(input) {
  if (input === null || typeof input !== 'object') return null;
  const id = cleanId(input.id);
  const activity = cleanText(input.activity, LIMITS.text);
  if (!id || !activity) return null;
  if (!CITIES.includes(input.city)) return null;
  if (!isValidDate(input.date)) return null;
  return { id, city: input.city, date: input.date, activity };
}

export function parseExpense(input) {
  if (input === null || typeof input !== 'object') return null;
  const id = cleanId(input.id);
  const label = cleanText(input.label, LIMITS.text);
  if (!id || !label) return null;
  if (!CATEGORIES.includes(input.category)) return null;
  if (!isValidDate(input.date)) return null;
  const amountThb = Number(input.amountThb);
  if (!Number.isFinite(amountThb) || amountThb <= 0 || amountThb > LIMITS.maxAmountThb) {
    return null;
  }
  return {
    id,
    label,
    category: input.category,
    date: input.date,
    amountThb: Math.round(amountThb * 100) / 100,
  };
}

export function parsePackingItem(input) {
  if (input === null || typeof input !== 'object') return null;
  const id = cleanId(input.id);
  const name = cleanText(input.name, LIMITS.text);
  if (!id || !name || typeof input.packed !== 'boolean') return null;
  return { id, name, packed: input.packed };
}

export function parseRate(value) {
  const rate = Number(value);
  return Number.isFinite(rate) && rate >= 1 && rate <= 1000 ? rate : null;
}

export const DEFAULT_STATE = Object.freeze({
  rateThbPerUsd: 36,
  notes: '',
  stops: [],
  expenses: [],
  packing: [],
});

function parseList(value, parseOne) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const item of value.slice(0, LIMITS.maxItems)) {
    const parsed = parseOne(item);
    if (parsed) out.push(parsed);
  }
  return out;
}

// Rebuild state from untrusted JSON (localStorage). Invalid entries are dropped.
export function parseState(raw) {
  let data;
  try {
    data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
  if (data === null || typeof data !== 'object') return structuredClone(DEFAULT_STATE);
  const notes = typeof data.notes === 'string' ? data.notes.slice(0, LIMITS.notes) : '';
  return {
    rateThbPerUsd: parseRate(data.rateThbPerUsd) ?? DEFAULT_STATE.rateThbPerUsd,
    notes,
    stops: parseList(data.stops, parseStop),
    expenses: parseList(data.expenses, parseExpense),
    packing: parseList(data.packing, parsePackingItem),
  };
}

export function sortStops(stops) {
  return [...stops].sort((a, b) => a.date.localeCompare(b.date));
}

export function totalThb(expenses) {
  const cents = expenses.reduce((sum, e) => sum + Math.round(e.amountThb * 100), 0);
  return cents / 100;
}

export function thbToUsd(thb, rate) {
  return Math.round((thb / rate) * 100) / 100;
}

export function totalsByCategory(expenses) {
  const out = {};
  for (const category of CATEGORIES) out[category] = 0;
  for (const e of expenses) out[e.category] = Math.round((out[e.category] + e.amountThb) * 100) / 100;
  return out;
}

export function packingProgress(items) {
  const packed = items.filter((i) => i.packed).length;
  return { packed, total: items.length };
}
