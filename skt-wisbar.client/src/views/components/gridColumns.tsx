import type { FieldOf, GridColumn, GridRow, Option } from 'enterract';
import { SearchCellEditor } from './SearchCellEditor';

type Key = string | number;

/**
 * Makes an editable grid column fit the line editors:
 * - a `select` column gets a searchable editor (type to filter), shows the option label and pastes by label;
 * - `required` is dropped: the service checks required values on save with an Indonesian message,
 *   instead of the grid marking every cell of a new blank row red.
 */
export function lineColumn<T>(col: GridColumn<T, undefined>): GridColumn<T, undefined> {
  const { required: _required, ...rest } = col;
  void _required;
  if (col.editor !== 'select') return rest;
  const optionsOf = (row: GridRow<T, undefined>): readonly Option<Key>[] => (typeof col.options === 'function' ? col.options(row) : col.options ?? []);
  const labelOf = (v: unknown, row: GridRow<T, undefined>) => (v === null || v === undefined || v === '' ? '' : optionsOf(row).find(o => o.key === v)?.label ?? String(v));
  const name = typeof col.header === 'string' ? col.header : col.label ?? '';
  return {
    ...rest,
    editor: 'text',
    copyAs: 'display',
    format: (v, row) => labelOf(v, row),
    parse: (text, row) => {
      const t = text.trim().toLowerCase();
      if (!t) return { ok: true, value: null };
      const o = optionsOf(row).find(x => x.label.toLowerCase() === t || String(x.key).toLowerCase() === t);
      return o ? { ok: true, value: o.key } : { ok: false };
    },
    renderEditor: editor => <SearchCellEditor<T> editor={editor} options={optionsOf(editor.row)} label={name} />,
  };
}

/**
 * A display-only column computed from the row. It gets a field of its own (its id): in enterract 0.1.1 a
 * column that shares its field with an editable column stops that column's editor from opening.
 */
export function computedColumn<T>(col: Omit<GridColumn<T, undefined>, 'field' | 'editor'> & { id: string }): GridColumn<T, undefined> {
  return { sortable: false, ...col, field: col.id as FieldOf<T> };
}
