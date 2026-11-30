import { useNavigate } from 'react-router';
import { DatePicker, Form, TextArea, TextField } from 'enterract';
import { Card, FormGrid, PageHeader, Wide } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { Loaded } from '@/views/components/feedback';
import { Num, Pick } from '@/views/components/fields';
import { options } from '@/views/components/options';
import { useAppForm } from '@/views/components/appForm';
import { ActionsBar, HeadGrid } from '@/views/components/DocumentParts';
import { useQuery } from '@/views/components/hooks';
import { href } from '@/views/app/links';
import { itemReclassificationController } from '@/controllers/movement/ItemReclassificationController';
import { inventoryController } from '@/controllers/inventory/InventoryController';
import { catalogController } from '@/controllers/reference/CatalogController';
import { fmtDate, fmtQty } from '@/utils/format';

type Values = {
  inventoryId: number | null; outAmount: number | null; newItemId: number | null; newBatchCode: string | null;
  newProductionDate: string | null; inAmount: number | null; palletCount: number | null; remarks: string | null;
};

const LABELS = { inventoryId: 'Stok di bin', outAmount: 'Jumlah keluar', newItemId: 'Item baru', newBatchCode: 'Kode batch baru', inAmount: 'Jumlah masuk' };

export function ReclassificationNewPage() {
  const navigate = useNavigate();
  const { data, error } = useQuery(async () => ({ stock: await inventoryController.stock(), c: await catalogController.load() }));
  const { form, pending } = useAppForm<Values, number>({
    initialValues: { inventoryId: null, outAmount: null, newItemId: null, newBatchCode: null, newProductionDate: null, inAmount: null, palletCount: null, remarks: null },
    required: ['inventoryId', 'outAmount', 'newItemId', 'newBatchCode', 'inAmount'],
    save: values => itemReclassificationController.create(values),
    success: 'Reklasifikasi dibuat',
    onSaved: id => navigate(href.reclassification(id)),
  });
  const v = form.values;
  return (
    <>
      <PageHeader title="Reklasifikasi baru" crumbs={[{ label: 'Pergerakan stok' }, { label: 'Reklasifikasi item', to: href.reclassifications() }, { label: 'Baru' }]}
        subtitle="Pilih stok di bin yang diubah, lalu item dan batch barunya. Keduanya tetap di bin yang sama." />
      <Loaded data={data} error={error}>{({ stock, c }) => {
        const src = stock.find(s => s.inventoryId === v.inventoryId);
        return (
          <Form form={form} errorSummary errorSummaryTitle="Periksa isian berikut sebelum menyimpan" labels={LABELS}>
            <Card title="Keluar: stok lama">
              <FormGrid>
                <Wide><Pick<number> label="Stok di bin" {...form.field('inventoryId')}
                  onChange={k => form.setValues({ inventoryId: k, outAmount: stock.find(x => x.inventoryId === k)?.available ?? null })}
                  options={options(stock.filter(s => s.available > 0), s => s.inventoryId, s => `${s.binCode} · ${s.batchCode} · ${s.itemCode} ${s.itemName}`, s => `${s.warehouseCode} · tersedia ${fmtQty(s.available, s.unitCode)}`)} /></Wide>
                <Num label="Jumlah keluar" suffix={src?.unitCode} helpText={src ? `Tersedia ${fmtQty(src.available, src.unitCode)}` : undefined} {...form.field('outAmount')} />
              </FormGrid>
              {src && <div style={{ marginTop: 12 }}><HeadGrid items={[{ label: 'Bin', value: <span className="code">{src.binCode}</span> }, { label: 'Gudang', value: src.warehouseCode }, { label: 'Kedaluwarsa', value: fmtDate(src.expiryDate) }]} /></div>}
            </Card>
            <Card title="Masuk: item baru">
              <FormGrid>
                <Pick<number> label="Item baru" options={options([...c.items.values()].filter(i => !i.isDeleted), i => i.id, i => i.label)} {...form.field('newItemId')} />
                <TextField label="Kode batch baru" inputClassName="code" helpText="Batch yang sudah ada untuk item itu dipakai lagi" {...form.field('newBatchCode')} />
                <DatePicker label="Tanggal produksi" helpText="Kedaluwarsa dihitung dari umur simpan item" {...form.field('newProductionDate')} />
                <Num label="Jumlah masuk" suffix={v.newItemId ? c.baseUnitCode(v.newItemId) : undefined} {...form.field('inAmount')} />
                <Num label="Pallet" precision={0} {...form.field('palletCount')} />
                <Wide><TextArea label="Alasan / catatan" autoGrow {...form.field('remarks')} /></Wide>
              </FormGrid>
            </Card>
          </Form>
        );
      }}</Loaded>
      <ActionsBar>
        <Btn onClick={() => navigate(href.reclassifications())}>Batal</Btn>
        <Btn type="submit" form={form.id} variant="primary" icon="save" loading={pending}>Simpan reklasifikasi</Btn>
      </ActionsBar>
    </>
  );
}
