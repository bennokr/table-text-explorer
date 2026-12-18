import { applyCodebook, previewCodebook, readCodebookFile } from './codebook.js';
import { templateWorkbook } from './codebook-template.js';
import { $, element } from './dom.js';

const SHOWN = 8;

function some(items) {
  const rest = items.length - SHOWN;
  return `${items.slice(0, SHOWN).join(', ')}${rest > 0 ? ` and ${rest} more` : ''}`;
}

function summaryLines(model, preview) {
  const { matched, unlisted, unknown, types, changes } = preview;
  const results = model.results.list().length;
  return [
    `${matched.length} of ${matched.length + unlisted.length} columns are described`,
    unlisted.length && `Not in the codebook: ${some(unlisted)}`,
    unknown.length && `In the codebook but not in the table: ${some(unknown)}`,
    types.length && `Type changes: ${some(types.map(type => `${type.name} (${type.from} → ${type.to})`))}`,
    changes.length && `Changes: ${changes.map(([name, count]) => `${name} on ${count}`).join(', ')}`,
    !types.length && !changes.length && 'Nothing about the columns would change',
    results && `${results} saved results were made with the current descriptions; they are kept and not refitted`,
  ].filter(Boolean);
}

function previewContent(model, preview) {
  const lines = summaryLines(model, preview).map(text => element('p', { class: 'dialog-note', text }));
  if (!preview.warnings.length) { return lines; }
  const warnings = element('details', {}, [element('summary', { text: `Warnings: ${preview.warnings.length}` }),
    element('ul', {}, preview.warnings.map(text => element('li', { text })))]);
  return [...lines, warnings];
}

function download(bytes, name) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  element('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// The codebook part of the column dialog. Nothing changes until the preview is applied.
export function codebookPanel(model, status, changed) {
  let pending = null;
  const reset = () => {
    pending = null;
    $('#codebook-preview').hidden = true;
    $('#codebook-error').textContent = '';
    $('#codebook-name').textContent = model.described.codebook?.name ?? 'No codebook loaded';
    $('#codebook-remove').disabled = !model.described.codebook;
  };
  const choose = async file => {
    reset();
    try {
      const codebook = readCodebookFile(file.name, await file.arrayBuffer());
      const preview = previewCodebook(model, codebook);
      $('#codebook-summary').replaceChildren(...previewContent(model, preview));
      $('#codebook-apply').disabled = !preview.matched.length;
      $('#codebook-preview').hidden = false;
      pending = codebook;
    } catch (error) { $('#codebook-error').textContent = `${file.name}: ${error.message}`; }
  };
  const apply = (codebook, message) => {
    changed(() => applyCodebook(model, codebook));
    reset();
    status(message);
  };
  $('#codebook-load').onclick = () => $('#codebook-file').click();
  $('#codebook-file').onchange = () => {
    const file = $('#codebook-file').files[0];
    if (file) { choose(file); }
    $('#codebook-file').value = '';
  };
  $('#codebook-apply').onclick = () => apply(pending, 'Codebook applied. Original values and fitted similarity maps are preserved.');
  $('#codebook-discard').onclick = reset;
  $('#codebook-remove').onclick = () => apply(null, 'Codebook removed. Original values and fitted similarity maps are preserved.');
  $('#codebook-template').onclick = () => download(templateWorkbook(model), `${model.name.replace(/\.[^.]+$/u, '')}-codebook.xlsx`);
  return reset;
}
