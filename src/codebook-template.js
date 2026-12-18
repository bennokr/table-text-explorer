import { tableSpec, toTables } from 'linked-codebook';
import * as XLSX from 'xlsx';
import { temporal } from './dates.js';
import { isOriginal } from './schema.js';

// A workbook pre-filled with what is known about the columns, to be edited and loaded again. Codes are listed only
// for categorical columns, so free text and identifiers never end up in a codebook.
const MAX_CODES = 200;
const slots = ['unit', 'unit_iri', 'variable', 'source', 'completeness', 'missing_range', 'mappings'];

const integer = value => /^-?(0|[1-9]\d*)$/u.test(String(value));

function datatype(field) {
  const types = {
    number: () => (field.unique.every(value => Number.isInteger(Number(value))) ? 'integer' : 'number'),
    categorical: () => {
      if (field.unique.every(value => typeof value === 'boolean')) { return 'boolean'; }
      return field.unique.every(integer) ? 'integer' : 'string';
    },
    text: () => 'string', boolean: () => 'boolean', date: () => 'date', datetime: () => 'datetime',
  };
  return types[field.kind]?.();
}

function level(field) {
  const allowed = { categorical: ['categorical', 'nominal', 'ordinal'], number: ['numerical', 'interval', 'ratio'] }[field.kind];
  if (!allowed) { return undefined; }
  return allowed.includes(field.level) ? field.level : allowed[0];
}

// Codes the metadata already lists, in its order.
function listedValues(field) {
  const known = field['x-linked-codebook']?.values;
  if (known) { return known; }
  return (field.categories ?? field.valueLabels ?? []).map(entry => ({ code: String(entry.value ?? entry), label: entry.label }));
}

function values(field) {
  const listed = listedValues(field);
  const missingCodes = new Set((field.missingValues ?? []).map(value => String(value.code ?? value)).filter(Boolean));
  const seen = new Set(listed.map(value => String(value.code)));
  const observed = field.kind === 'categorical' && field.unique.length <= MAX_CODES ? field.unique.map(String).sort(
    (a, b) => a.localeCompare(b, undefined, { numeric: true })) : [];
  const all = [...listed, ...[...observed, ...missingCodes].filter(code => !seen.has(code)).map(code => ({ code }))];
  const unique = [...new Map(all.map(value => [String(value.code), value])).values()];
  return unique.map(value => (missingCodes.has(String(value.code)) ? { ...value, missing: true } : value));
}

// Empty strings, empty lists and false say nothing in a codebook.
const present = record => Object.fromEntries(Object.entries(record)
  .filter(([, value]) => value !== undefined && value !== null && value !== '' && value !== false && value.length !== 0));

function column(field) {
  const extension = field['x-linked-codebook'] ?? {};
  return present({
    ...Object.fromEntries(slots.map(slot => [slot, extension[slot]])),
    name: field.name, label: field.label, description: field.description,
    datatype: datatype(field), format: temporal(field) ? field.format : undefined, level: level(field),
    values: values(field), closed: extension.closed ?? Boolean(field.categories),
    minimum: field.constraints?.minimum, maximum: field.constraints?.maximum,
    group: field.group, applies_when: field.appliesWhen, identifying: field.identifier,
  });
}

export function templateProfile(model) {
  return { ...model.described.codebook?.schema['x-linked-codebook'], columns: model.fields.filter(isOriginal).map(column) };
}

// Excel keeps what it is given: codes stay text (leading zeros survive), numbers and booleans become real cells.
function typedRows(title, rows) {
  const spec = Object.values(tableSpec.sheets).find(sheet => sheet.title === title);
  const convert = { number: Number, integer: Number, boolean: cell => cell === 'true' };
  const [head, ...body] = rows;
  return [head, ...body.map(row => row.map((cell, index) => {
    const typed = convert[spec.kinds?.[head[index]]];
    return cell !== '' && typed ? typed(cell) : cell;
  }))];
}

export function templateWorkbook(model) {
  const book = XLSX.utils.book_new();
  const tables = toTables(templateProfile(model));
  tables.Values ??= [['column', 'code', 'label', 'description', 'missing']];
  for (const [title, rows] of Object.entries(tables)) {
    const typed = title === 'Dataset' ? rows : typedRows(title, rows);
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(typed), title);
  }
  return XLSX.write(book, { type: 'array', bookType: 'xlsx' });
}
