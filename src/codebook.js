import { parseCondition } from 'linked-codebook';
import { readCodebook } from './codebook-profile.js';
import { schemaMetadata } from './field-metadata.js';
import { inferSchema, isOriginal, originalRows } from './schema.js';

// A codebook a person loads onto the open table. It layers over what the table brought itself (SAV metadata, an
// example's descriptors), so removing it returns to that.
function checkedSchema(schema) {
  const fields = schema?.fields;
  if (!Array.isArray(fields) || !fields.length || fields.some(field => typeof field?.name !== 'string')) {
    throw new Error('Not a Table Schema: expected a "fields" list in which every field has a name.');
  }
  return schema;
}

export function readCodebookFile(name, bytes) {
  const warnings = [];
  const extension = name.split('.').at(-1).toLowerCase();
  if (extension === 'xlsx') {
    return { name, schema: readCodebook(bytes, { onWarning: message => warnings.push(message) }), warnings };
  }
  if (extension !== 'json') { throw new Error('Choose a codebook as .xlsx or Table Schema .json.'); }
  return { name, schema: checkedSchema(JSON.parse(new TextDecoder().decode(bytes))), warnings };
}

const codes = field => (field.missingValues ?? []).filter(value => String(value.code ?? value) !== '');

// What a codebook can change about a column, and how to say that it did.
const aspects = [
  ['labels', field => field.label],
  ['descriptions', field => field.description],
  ['value labels', field => (field.valueLabels?.length ? field.valueLabels : undefined)],
  ['groups', field => field.group],
  ['routing rules', field => field.appliesWhen],
  ['missing codes', field => (codes(field).length ? codes(field) : undefined)],
];

function changedAspects(pairs) {
  return aspects.map(([name, read]) => [name, pairs.filter(([before, after]) =>
    read(after) !== undefined && JSON.stringify(read(after)) !== JSON.stringify(read(before))).length])
    .filter(([, count]) => count);
}

function fieldWarnings(field) {
  const warnings = [];
  if (field['x-linked-codebook']?.missing_range) {
    warnings.push(`${field.name}: missing value ranges are not applied; list the codes instead`);
  }
  if (!field.appliesWhen) { return warnings; }
  try { parseCondition(field.appliesWhen); } catch (error) {
    warnings.push(`${field.name}: routing rule cannot be read (${error.message})`);
  }
  return warnings;
}

const describedBy = (model, codebook) => (codebook
  ? schemaMetadata(codebook.schema, model.described.source) : model.described.source);

// What applying would do, without changing anything.
export function previewCodebook(model, codebook) {
  const before = model.fields.filter(isOriginal);
  const after = inferSchema(originalRows(model), describedBy(model, codebook), model.config);
  const byName = new Map(after.map(field => [field.name, field]));
  const listed = new Set(codebook.schema.fields.map(field => field.name));
  const names = new Set(before.map(field => field.name));
  const pairs = before.map(field => [field, byName.get(field.name)]);
  return {
    matched: [...listed].filter(name => names.has(name)),
    unlisted: [...names].filter(name => !listed.has(name)),
    unknown: [...listed].filter(name => !names.has(name)),
    types: pairs.filter(([old, next]) => old.kind !== next.kind).map(([old, next]) => ({ name: old.name, from: old.kind, to: next.kind })),
    changes: changedAspects(pairs),
    warnings: [...codebook.warnings, ...after.filter(field => listed.has(field.name)).flatMap(fieldWarnings)],
  };
}

// `null` removes the loaded codebook.
export function applyCodebook(model, codebook) {
  model.describe(describedBy(model, codebook));
  model.described.codebook = codebook;
}
