import { inferColumn, isIdentifierName } from 'linked-codebook';
import { dateNumber, temporal } from './dates.js';

export const missing = (value, field) => value === null || value === undefined || value === '' || value === '\\N'
  || Boolean(field?.missingValues?.some(code => String(value) === String(code.value ?? code)));
export const keyOf = (value, field) => missing(value, field) ? 'missing:' : `${typeof value}:${String(value)}`;

// Low-cardinality text is far more likely to be categorical than low-cardinality numbers,
// so each data type has its own limit. Value labels count as evidence for either.
export const defaultLimits = Object.freeze({ text: 50, number: 8 });

export function categoryLimits(config = {}) {
  return { text: config.categoryLimit ?? defaultLimits.text,
    number: config.numericCategoryLimit ?? defaultLimits.number };
}

// The rules that decide the kind of a column live in linked-codebook. A column is a boolean, a date
// or a datetime by its datatype, and categorical or numeric by its level.
function kindOf(values, base, limits) {
  if (base.kind) { return base.kind; }
  if (!values.length) { return 'empty'; }
  const options = { identifier: base.identifier, labelled: base.valueLabels.length > 0, limits };
  const { datatype, level } = inferColumn(values, options);
  if (['boolean', 'date', 'datetime'].includes(datatype)) { return datatype; }
  if (level === 'categorical' || repeatedLabels(base.unique, values.length, datatype, level, limits)) { return 'categorical'; }
  return level === 'numerical' ? 'number' : 'text';
}

// linked-codebook leaves long labels uncategorised ("Gerecht in eerste aanleg van Curaçao" among 23 courts
// of 2,360 rulings). A text column whose few values each repeat at least five times is a category.
function repeatedLabels(unique, count, datatype, level, limits) {
  return datatype === 'string' && !level && unique.length > 1 && unique.length <= limits.text && count >= 5 * unique.length;
}

// A column of single tokens that are almost all different (ECLI numbers, codes, user names) identifies records;
// it is not text to describe, so it stays out of default text fields and views.
function looksLikeIdentifier(unique, count) {
  const sample = unique.slice(0, 200).map(String);
  const tokens = sample.every(value => value.length <= 40 && !/\s/u.test(value));
  return typeof unique[0] === 'string' && count > 20 && unique.length >= 0.95 * count && tokens;
}

// A codebook may type a code as a number where the table holds text (a CSV), or the other way round. A label
// belongs to the value as the table holds it.
function matchedLabels(labels = [], unique) {
  const held = new Map(unique.map(value => [String(value), value]));
  return labels.map(pair => (held.has(String(pair.value)) ? { ...pair, value: held.get(String(pair.value)) } : pair));
}

function inferField(name, rows, metadata, limits = categoryLimits()) {
  const values = rows.map(row => row[name]).filter(value => !missing(value, metadata));
  const unique = [...new Map(values.map(value => [keyOf(value), value])).values()];
  const base = { ...metadata, name, unique, count: values.length, missing: rows.length - values.length, identifier: metadata?.identifier ?? (isIdentifierName(name) || looksLikeIdentifier(unique, values.length)),
    empty: !values.length, constant: unique.length === 1,
    storage: typeof values[0], label: metadata?.label, valueLabels: matchedLabels(metadata?.valueLabels, unique) };
  return { ...base, kind: kindOf(values, base, limits) };
}

export function inferSchema(rows, metadata = {}, config = {}) {
  const names = [...new Set(rows.flatMap(row => Object.keys(row)))];
  return names.map(name => {
    const field = inferField(name, rows, metadata[name], categoryLimits(config));
    const kind = config.overrides && Object.hasOwn(config.overrides, name) ? config.overrides[name] : field.kind;
    return { ...field, kind };
  });
}

// Columns of the table itself, as opposed to annotations, result columns and computed ones.
export const isOriginal = field => !field.derived && !field.annotation && !field.computed;

export function originalRows(model) {
  const names = model.fields.filter(isOriginal).map(field => field.name);
  return model.rows.map(row => Object.fromEntries(names.map(name => [name, row[name]])));
}

export function numberOf(value, field) {
  if (missing(value, field)) { return NaN; }
  if (temporal(field)) { return dateNumber(value, field.format); }
  const result = Number(value);
  return Number.isFinite(result) ? result : NaN;
}

export function categoryLabel(value, field) {
  if (missing(value, field)) { return '(missing)'; }
  const entry = field.valueLabels.find(pair => pair.value === value);
  if (field.snapshot && entry) { return entry.label; }
  return entry ? `${value} · ${entry.label}` : String(value);
}

export const categorical = field => ['categorical', 'boolean'].includes(field.kind);
