import assert from 'node:assert/strict';
import test from 'node:test';
import { comparisonSets } from '../src/term-view.js';
import { lexiconFrom } from '../src/lexicon-parse.js';
import { loadLexicon } from './lexicon-files.mjs';
import { phraseSettings, retainPhraseSettings } from '../src/phrase-config.js';
import { Dataset } from '../src/state.js';

test('subset descriptions use disjoint comparisons and intersect selections with visible records', () => {
  const model = { rows: Array(6).fill({}), visible: [4, 1, 3], selected: new Set([0, 1, 4]) };
  assert.deepEqual(comparisonSets(model, 'selection'), { subset: [4, 1], comparison: [3] });
  assert.deepEqual(comparisonSets(model, 'filtered'), { subset: [4, 1, 3], comparison: [0, 2, 5] });
  assert.deepEqual([...model.selected], [0, 1, 4]);
});

test('negations are never stopwords, and explicit additional stopwords are respected', () => {
  const languages = loadLexicon();
  const stop = config => lexiconFrom(languages, config).stop;
  assert.ok(!stop({ language: 'nl', stopwords: '' }).includes('niet'));
  assert.ok(stop({ language: 'nl', stopwords: 'NIET,prima' }).includes('niet'));
  assert.ok(stop({ language: 'nl', stopwords: '' }).includes('deze'));
});

test('independent map columns do not change the retained shared phrase selection', () => {
  const model = new Dataset();
  model.load({ name: 'shared', rows: [{ text: 'first text', notes: 'other text' }] });
  const original = phraseSettings(model);
  retainPhraseSettings(model);
  model.configure({ ...model.config, mode: 'sentences', features: ['notes'] });
  assert.deepEqual(phraseSettings(model), original);
  const saved = model.phraseConfig;
  retainPhraseSettings(model);
  assert.strictEqual(model.phraseConfig, saved);
});

test('a survey map does not narrow the phrase cloud to the survey columns', () => {
  const model = new Dataset();
  const answer = name => ({ [name]: 'a few words about this' });
  model.load({ name: 'survey', rows: [{ ...answer('first'), ...answer('second'), choice: 'yes' }, { ...answer('first'), ...answer('second'), choice: 'no' }] });
  const original = phraseSettings(model).fields;
  model.configure({ ...model.config, mode: 'survey', features: ['choice'] });
  assert.deepEqual(phraseSettings(model).fields, original);
  retainPhraseSettings(model);
  assert.deepEqual(model.phraseConfig.fields, original);
});

test('automatic phrase columns discount text with many missing values', () => {
  const model = new Dataset();
  const rows = Array.from({ length: 60 }, (_, i) => ({
    complete: `A short answer with example ${i}`,
    sparse: i < 10 ? `A substantially longer answer with many different words in example number ${i}` : '',
  }));
  model.load({ name: 'responses', rows });
  assert.deepEqual(phraseSettings(model).fields, ['complete']);
});
