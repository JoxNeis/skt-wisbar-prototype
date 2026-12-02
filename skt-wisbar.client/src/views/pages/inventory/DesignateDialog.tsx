import { DatePicker, Dialog, Form } from 'enterract';
import { Wide } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { Choice, Num, Pick } from '@/views/components/fields';
import { options } from '@/views/components/options';
import { useAppForm } from '@/views/components/appForm';
import { inventoryController } from '@/controllers/inventory/InventoryController';
import type { Catalog } from '@/controllers/reference/CatalogController';
import { localDate } from '@/utils/format';

type Values = { binId: number | null; itemId: number | null; maximumAmount: number | null; validFrom: string | null };

/** Designate a bin for an item with a maximum amount (in the item's base unit), from a date. */
export function DesignateDialog({ c, binId, binOptions, onClose, onDone }: { c: Catalog; binId?: number; binOptions?: Array<{ key: number; label: string }>; onClose: () => void; onDone: () => void }) {
  const { form, pending } = useAppForm<Values, void>({
    initialValues: { binId: binId ?? null, itemId: null, maximumAmount: null, validFrom: localDate() },
    required: ['binId', 'itemId', 'maximumAmount'],
    save: values => inventoryController.designate(values),
    success: 'Designasi disimpan',
    onSaved: onDone,
  });
  const itemId = form.values.itemId;
  return (
    <Dialog open onClose={onClose} size="md" title={binId ? `Designasi bin ${c.bin(binId)?.code ?? ''}` : 'Designasi bin baru'}
      footer={<><Btn onClick={onClose}>Batal</Btn><Btn type="submit" form={form.id} variant="primary" icon="bookmark" loading={pending}>Simpan designasi</Btn></>}>
      <Form form={form} columns={2} errorSummary errorSummaryTitle="Periksa isian berikut" labels={{ binId: 'Bin', itemId: 'Item', maximumAmount: 'Maksimum' }}>
        {!binId && <Wide><Choice<number> label="Bin" options={binOptions ?? []} {...form.field('binId')} /></Wide>}
        <Wide><Pick<number> label="Item" options={options([...c.items.values()].filter(i => !i.isDeleted), i => i.id, i => i.label)} {...form.field('itemId')} /></Wide>
        <Num label="Maksimum" suffix={itemId ? c.baseUnitCode(itemId) : undefined} helpText="Dalam satuan dasar item" {...form.field('maximumAmount')} />
        <DatePicker label="Berlaku mulai" {...form.field('validFrom')} />
      </Form>
    </Dialog>
  );
}
