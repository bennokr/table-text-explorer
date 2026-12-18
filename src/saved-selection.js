import { $, options } from './dom.js';
import { Events } from './events.js';

const count = number => number.toLocaleString();

function membershipSummary(included, total, visible) {
  const hidden = total - visible;
  const outside = `${count(total - included)} outside the saved set`;
  return `${count(included)} included · ${outside}${hidden ? `, including ${count(hidden)} hidden by the filter` : ''}.`;
}

function addSavedSelection(model, name, ids, query) {
  if (!name || model.fields.some(field => field.name === name)) { throw new Error('Choose a new, nonempty column name.'); }
  const members = new Set(ids);
  const total = model.rows.length;
  const visible = model.visible.length;
  const description = [membershipSummary(members.size, total, visible), query && `Query at capture: ${query}`].filter(Boolean).join(' ');
  for (const [id, row] of model.rows.entries()) { row[name] = members.has(id); }
  const unique = members.size === total ? [true] : [true, false];
  model.fields.push({ name, description, kind: 'boolean', storage: 'boolean', unique, count: total, missing: 0,
    identifier: false, annotation: true, snapshot: true, valueLabels: [
      { value: true, label: 'Included' }, { value: false, label: 'Outside saved set' },
    ] });
  model.fieldRevisions.set(name, 1);
  model.emit(Events.SCHEMA);
  model.refresh();
}

export function bindSavedSelection(model, search, status) {
  const button = $('#mark-selection');
  const dialog = $('#mark-dialog');
  const scope = $('#mark-scope');
  const name = $('#mark-name');
  const error = $('#mark-error');
  let sources;
  const sync = () => { button.disabled = !model.selected.size && !(model.pinned && model.visible.length); };
  for (const type of [Events.DATA, Events.VIEW, Events.SELECTION]) { model.on(type, sync); }
  model.on(Events.DATA, () => dialog.close());
  scope.onchange = () => {
    $('#mark-preview').textContent = membershipSummary(sources[scope.value].ids.length, model.rows.length, model.visible.length);
  };
  button.onclick = () => {
    sources = {
      highlight: { ids: search.highlightSettled() ? model.visible.filter(id => model.selected.has(id)) : [], query: search.appliedInput },
      filtered: { ids: model.pinned ? [...model.visible] : [], query: search.pinnedQuery },
    };
    const choices = [['highlight', 'Highlighted records'], ['filtered', 'Current filtered records']]
      .filter(([key]) => sources[key].ids.length).map(([key, label]) => [key, `${label} · ${count(sources[key].ids.length)}`]);
    if (!choices.length) { status('Resolve the search query before marking the highlight.', true); return; }
    options(scope, choices, choices[0][0]);
    name.value = '';
    error.textContent = '';
    scope.onchange();
    dialog.showModal();
  };
  $('#mark-form').onsubmit = event => {
    event.preventDefault();
    try {
      if (scope.value === 'highlight' && !search.highlightSettled()) {
        throw new Error('Resolve the search query before marking the highlight.');
      }
      const { ids, query } = sources[scope.value];
      addSavedSelection(model, name.value.trim(), ids, query);
      dialog.close();
      status(`Created column “${name.value.trim()}” · ${count(ids.length)} records included.`);
    } catch (problem) { error.textContent = problem.message; }
  };
}
