import assert from 'node:assert/strict';
import test from 'node:test';
import * as XLSX from 'xlsx';
import { applyCodebook, previewCodebook, readCodebookFile } from '../src/codebook.js';
import { templateProfile, templateWorkbook } from '../src/codebook-template.js';
import { categoryLabel } from '../src/schema.js';
import { Dataset } from '../src/state.js';

// As a CSV import holds them: every cell is text.
const rows = Array.from({ length: 24 }, (_, id) => ({ record_id: `r${String(id).padStart(3, '0')}`,
  smokes: String(id % 2), packs: id % 2 ? String(1 + (id % 3)) : '', mood: ['01', '02', '99'][id % 3],
  score: String(id * 1.5), notes: `Record ${id} has a free text note that is long enough to be prose` }));

function load(metadata) {
  const model = new Dataset();
  model.load({ rows, name: 'survey.csv', metadata });
  return model;
}

const field = (model, name) => model.fields.find(item => item.name === name);
const kinds = model => Object.fromEntries(model.fields.map(item => [item.name, item.kind]));

const schema = { fields: [
  { name: 'smokes', type: 'integer', title: 'Smokes', 'x-linked-codebook': { level: 'nominal', group: 'Habits',
    values: [{ code: '0', label: 'No' }, { code: '1', label: 'Yes' }] } },
  { name: 'packs', type: 'integer', 'x-linked-codebook': { applies_when: '[smokes] = 1' } },
  { name: 'mood', type: 'string', missingValues: ['99'], 'x-linked-codebook': { level: 'ordinal' } },
  { name: 'absent', type: 'string' },
] };
const codebook = { name: 'book.json', schema, warnings: [] };

test('a preview reports matches and changes without changing the table', () => {
  const model = load();
  const preview = previewCodebook(model, codebook);
  assert.deepEqual(preview.matched, ['smokes', 'packs', 'mood']);
  assert.deepEqual(preview.unknown, ['absent']);
  assert.deepEqual(preview.unlisted, ['record_id', 'score', 'notes']);
  assert.deepEqual(Object.fromEntries(preview.changes), { labels: 1, 'value labels': 1, groups: 1, 'routing rules': 1, 'missing codes': 1 });
  assert.equal(field(model, 'smokes').label, undefined);
  assert.equal(model.described.codebook, null);
});

test('applying keeps annotations, views and settings, and removing returns to the table', () => {
  const model = load();
  const before = kinds(model);
  model.addAnnotation('mine', new Map([[0, 'seen']]));
  model.config.overrides = { score: 'text' };
  model.config.language = 'en';
  model.views = [{ id: 'view-1', type: 'scatter', x: '', y: '', color: '' }];

  applyCodebook(model, codebook);
  assert.equal(field(model, 'smokes').label, 'Smokes');
  assert.equal(categoryLabel('1', field(model, 'smokes')), '1 · Yes', 'numeric codes label text cells');
  assert.equal(field(model, 'mood').missing, 8);
  assert.equal(field(model, 'score').kind, 'text', 'the override still wins');
  assert.equal(field(model, 'mine').annotation, true);
  assert.equal(model.rows[0].mine, 'seen');
  assert.equal(model.config.language, 'en');
  assert.equal(model.rows[0]['Not shown'], 1);

  model.views[0].color = 'Not shown';
  applyCodebook(model, null);
  assert.equal(field(model, 'Not shown'), undefined);
  assert.equal('Not shown' in model.rows[0], false);
  assert.equal(model.views[0].color, '');
  assert.equal(field(model, 'smokes').label, undefined);
  assert.deepEqual(kinds(model), { ...before, score: 'text', mine: 'categorical' });
});

test('a codebook that says nothing about missing codes keeps those the table brought', () => {
  const model = load({ mood: { missingValues: ['99'] } });
  applyCodebook(model, { name: 'b.json', schema: { fields: [{ name: 'mood', title: 'Mood' }] }, warnings: [] });
  assert.equal(field(model, 'mood').missing, 8);
});

test('the template loads back to the same columns and keeps codes as text', () => {
  const model = load();
  applyCodebook(model, codebook);
  const described = kinds(model);
  const read = readCodebookFile('filled.xlsx', templateWorkbook(model));
  assert.deepEqual(read.warnings, []);
  const fresh = load();
  applyCodebook(fresh, read);
  assert.deepEqual(kinds(fresh), described);
  assert.deepEqual(field(fresh, 'mood').missingValues, ['99']);
  assert.equal(field(fresh, 'smokes').group, 'Habits');
  assert.equal(field(fresh, 'packs').appliesWhen, '[smokes] = 1');
  const columns = Object.fromEntries(templateProfile(model).columns.map(column => [column.name, column]));
  assert.deepEqual(columns.mood.values.map(value => value.code), ['01', '02', '99']);
  assert.equal(columns.notes.values, undefined, 'free text is not listed');
  assert.equal(columns.record_id.values, undefined, 'identifiers are not listed');
});

test('a plain table gets a template without warnings', () => {
  const read = readCodebookFile('plain.xlsx', templateWorkbook(load()));
  assert.deepEqual(read.warnings, []);
  assert.equal(read.schema.fields.length, 6);
});

test('unreadable codebooks are refused with a reason', () => {
  const bytes = text => new TextEncoder().encode(text);
  assert.throws(() => readCodebookFile('a.csv', bytes('name')), /xlsx or Table Schema/u);
  assert.throws(() => readCodebookFile('a.json', bytes('[{"x":1}]')), /Not a Table Schema/u);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['x'], [1]]), 'Data');
  assert.throws(() => readCodebookFile('a.xlsx', XLSX.write(book, { type: 'array', bookType: 'xlsx' })), /no columns found/u);
});
