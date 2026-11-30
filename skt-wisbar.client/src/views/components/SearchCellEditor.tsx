import { useEffect, useRef, useState } from 'react';
import { ComboBox, type GridEditorProps, type Option } from 'enterract';

type Key = string | number;

/**
 * A searchable drop-down inside a grid cell. Typing on the cell starts the search with that character;
 * Enter or a double click opens the full list. Picking an option saves the cell.
 */
export function SearchCellEditor<T>({ editor, options, label }: { editor: GridEditorProps<T, undefined>; options: readonly Option<Key>[]; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const original = (editor.row.data[editor.column.field] ?? null) as Key | null;
  // the grid hands over the typed character as the draft when editing started by typing
  const [seed] = useState(() => (typeof editor.value === 'string' && !options.some(o => o.key === editor.value) ? editor.value : null));
  const [value] = useState<Key | null>(() => (seed !== null ? original : (editor.value as Key | null) ?? null));

  useEffect(() => {
    if (seed !== null) editor.onChange(original);
    const input = ref.current?.querySelector('input');
    if (!input) return;
    input.focus();
    if (seed) {
      // put the typed character into the search box, which opens the filtered list
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, seed);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      input.select();
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    }
    // run once, when the editor opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={ref}>
      <ComboBox<Key> label={label} hideLabel size="sm" options={options} value={value} match="contains" emptyText="Tidak ada yang cocok"
        onChange={k => { editor.onChange(k); editor.commit(k); }} />
    </div>
  );
}
