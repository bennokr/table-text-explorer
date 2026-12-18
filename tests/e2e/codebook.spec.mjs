import { readFile } from 'node:fs/promises';
import { test, expect, importRows, snapshot } from './fixtures.mjs';

const rows = Array.from({ length: 24 }, (_, id) => ({ id, smokes: id % 2, packs: id % 2 ? 1 + (id % 3) : '' }));
const schema = { fields: [
  { name: 'smokes', type: 'integer', title: 'Smokes', 'x-linked-codebook': { level: 'nominal',
    values: [{ code: '0', label: 'No' }, { code: '1', label: 'Yes' }] } },
  { name: 'packs', type: 'integer', 'x-linked-codebook': { applies_when: '[smokes] = 1' } },
] };
const names = async page => (await snapshot(page)).fields.map(field => field.name);

test('a codebook is previewed, applied to the open table, downloaded and removed', async ({ app: { page } }) => {
  await importRows(page, rows, true);
  await page.locator('#column-types').click();
  await page.setInputFiles('#codebook-file', { name: 'book.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(schema)) });
  await expect(page.locator('#codebook-summary')).toContainText('2 of 3 columns are described');
  expect(await names(page)).not.toContain('Not shown');
  await page.locator('#codebook-apply').click();
  await expect(page.locator('#codebook-name')).toHaveText('book.json');
  expect(await names(page)).toContain('Not shown');

  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#codebook-template').click()]);
  expect(download.suggestedFilename()).toBe('synthetic-codebook.xlsx');
  await page.setInputFiles('#codebook-file', { name: 'filled.xlsx', mimeType: 'application/octet-stream', buffer: await readFile(await download.path()) });
  await expect(page.locator('#codebook-summary')).toContainText('3 of 3 columns are described');
  await page.locator('#codebook-discard').click();

  await page.locator('#codebook-remove').click();
  await expect(page.locator('#codebook-name')).toHaveText('No codebook loaded');
  expect(await names(page)).not.toContain('Not shown');

  await page.setInputFiles('#codebook-file', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(page.locator('#codebook-error')).toContainText('Not a Table Schema');
});
