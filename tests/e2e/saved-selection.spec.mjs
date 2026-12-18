import { readFile } from 'node:fs/promises';
import { test, expect, importRows, query, snapshot } from './fixtures.mjs';

test('marks highlighted and filtered records as independent Boolean columns', async ({ app: { page } }, info) => {
  await importRows(page);
  const mark = page.getByRole('button', { name: 'Mark as column…' });
  await expect(mark).toBeDisabled();
  await query(page, 'group=camera');
  await page.click('#filter-selection');
  await query(page, 'id<6');
  await expect.poll(async () => (await snapshot(page)).selected.length).toBe(6);
  await mark.click();
  await expect(page.locator('#mark-scope').locator('option:checked')).toHaveText('Highlighted records · 6');
  await expect(page.locator('#mark-preview')).toContainText('6 included · 18 outside the saved set, including 12 hidden');
  await page.locator('#mark-name').fill('Review');
  await page.getByRole('button', { name: 'Create column' }).click();
  expect((await snapshot(page)).visible).toBe(12);
  expect((await snapshot(page)).selected).toHaveLength(6);
  await expect(page.locator('th').filter({ hasText: 'Review' })).toHaveAttribute('title', /Query at capture:.*id/);

  await page.click('#clear-selection');
  await mark.click();
  await expect(page.locator('#mark-scope').locator('option:checked')).toHaveText('Current filtered records · 12');
  await page.locator('#mark-name').fill('Camera group');
  await page.getByRole('button', { name: 'Create column' }).click();

  await page.click('#clear-filters');
  await query(page, 'Review=true');
  await expect.poll(async () => (await snapshot(page)).selected.length).toBe(6);
  await expect(page.locator('#terms-color optgroup[label="Saved selections"] option')).toHaveCount(2);
  await page.selectOption('#terms-color', 'col:Review');
  await expect(page.locator('#terms-results')).toContainText('Both sides of the saved selection need enough records', { timeout: 60000 });
  await page.click('#export');
  await page.selectOption('#export-format', 'json');
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download table' }).click();
  const file = info.outputPath('marked.json');
  await (await downloaded).saveAs(file);
  const rows = JSON.parse(await readFile(file, 'utf8'));
  expect(rows.map(row => row.Review)).toEqual(rows.map(row => row.id < 6));
  expect(rows.map(row => row['Camera group'])).toEqual(rows.map(row => row.group === 'camera'));
});
