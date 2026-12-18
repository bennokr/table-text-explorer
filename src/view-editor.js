import './variable-picker.js';
import { variableOptions } from './variable-options.js';
import { element, options } from './dom.js';
import { categorical } from './schema.js';
import { eligibleFields, isProjection, isResultView, isColorView, viewTypes, changeViewType } from './view-config.js';
import { Events } from './events.js';

const FOLLOW_LEGEND = '\x00follow-legend';

function resultSelect(label, name, change) {
  const select = element('select', { 'aria-label': name, onchange: event => change(event.target.value) });
  return { select, label: element('label', { class: 'control' }, [element('abbr', { text: `${label}:`, title: name }), select]) };
}

function fieldPicker(label, name, change) {
  const select = element('variable-picker', { 'aria-label': name });
  select.addEventListener('change', event => change(event.detail.selected[0]));
  return { select, label: element('span', { class: 'control' }, [element('abbr', { text: `${label}:`, title: name }), select]) };
}

function pickerOptions(picker, fields, selected) {
  picker.variables = fields;
  picker.selected = [selected ?? ''];
}

export class ViewEditor {
  constructor(model, config, change) {
    this.model = model;
    this.config = config;
    this.type = element('select', { class: 'view-type', 'aria-label': 'Chart type',
      onchange: event => change(changeViewType(model, config, event.target.value)) });
    options(this.type, viewTypes, config.type);
    this.x = fieldPicker('X', 'X column', x => change({ x }));
    this.y = fieldPicker('Y', 'Y column', y => change({ y }));
    this.legend = resultSelect('L', 'Clustering', resultId => change({ resultId }));
    this.map = resultSelect('M', 'Similarity map', resultId => change({ resultId }));
    this.color = fieldPicker('C', 'Color by', color => change({ color: color === FOLLOW_LEGEND ? config.color : color,
      manualColor: config.type === 'map' && color !== FOLLOW_LEGEND }));
    this.fields = element('div', { class: 'controls' }, [this.map.label, this.legend.label, this.x.label, this.y.label, this.color.label]);
    this.name = element('input', { 'aria-label': 'View name', placeholder: 'Automatic name',
      onchange: event => change({ title: event.target.value.trim() }) });
    this.nameLabel = element('label', { class: 'view-name', text: 'Name' }, [this.name]);
    this.bins = element('input', { type: 'number', min: '2', max: '100', step: '1', 'aria-label': 'Histogram bins', placeholder: 'Auto',
      onchange: event => change({ bins: Math.round(Number(event.target.value)) || 0 }) });
    this.binsLabel = element('label', { class: 'view-bins', text: 'Bins' }, [this.bins]);
    this.cleanup = model.on(Events.ANNOTATION, () => this.sync());
    this.sync();
  }

  sync() {
    const view = this.config;
    const key = JSON.stringify([view.type, view.x, view.y, view.color, view.bins, view.title, view.resultId, view.legendId, view.manualColor,
      this.model.results.list().filter(result => result.kind !== 'representation').map(result => [result.id, result.mapName, result.name]),
      this.model.fields.map(field => [field.name, field.kind, field.missing])]);
    if (key === this.key) { return; }
    this.key = key;
    this.type.value = view.type;
    const fields = variableOptions(eligibleFields(this.model.fields, view.type), this.model.rows.length);
    const axes = view.type === 'scatter' ? [{ id: '', label: '# Row' }, ...fields] : fields;
    pickerOptions(this.x.select, axes, view.x);
    pickerOptions(this.y.select, axes, view.y);
    this.syncColor(view);
    const maps = this.model.results.list('projection').map(result => [result.id, result.mapName ?? result.name]);
    options(this.map.select, [['', 'Choose map…'], ...maps], view.resultId);
    const clusters = this.model.results.list('clustering').map(result => [result.id, result.name]);
    options(this.legend.select, [['', 'Choose clustering…'], ...clusters], view.resultId);
    this.legend.label.hidden = view.type !== 'legend';
    this.map.label.hidden = !isProjection(view.type);
    this.x.label.hidden = isResultView(view.type);
    this.y.label.hidden = !['scatter', 'heatmap'].includes(view.type);
    this.color.label.hidden = !isColorView(view.type);
    this.binsLabel.hidden = view.type !== 'histogram';
    this.bins.value = view.bins || '';
    this.name.value = view.title || '';
    for (const item of [this.map, this.legend]) { item.select.title = item.select.selectedOptions[0]?.textContent || 'None'; }
  }

  syncColor(view) {
    const colors = variableOptions(this.model.fields.filter(categorical), this.model.rows.length);
    const choices = [{ id: '', label: 'None' }, ...colors];
    if (view.legendId) { choices.unshift({ id: FOLLOW_LEGEND, label: 'Follow adjacent legend' }); }
    pickerOptions(this.color.select, choices, view.legendId && !view.manualColor ? FOLLOW_LEGEND : view.color);
  }

  destroy() { this.cleanup(); }
}
