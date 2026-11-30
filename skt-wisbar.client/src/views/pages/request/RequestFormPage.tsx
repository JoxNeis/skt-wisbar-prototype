import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Alert, DatePicker, Form, TextArea, TimePicker, updateRowData, useGridRows, useUnsavedChangesPrompt, type GridColumn, type GridRow } from 'enterract';
import { useAppForm } from '@/views/components/appForm';
import { Card, PageHeader, Wide } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { Loaded } from '@/views/components/feedback';
import { Choice } from '@/views/components/fields';
import { options } from '@/views/components/options';
import { LineEditor } from '@/views/components/LineEditor';
import { computedColumn } from '@/views/components/gridColumns';
import { liveRows } from '@/views/components/gridRows';
import { ActionsBar } from '@/views/components/DocumentParts';
import { useQuery } from '@/views/components/hooks';
import { useSession } from '@/views/app/SessionProvider';
import { href, requestTypeOfSlug } from '@/views/app/links';
import { requestController, REQUEST_PERMISSION, type RequestFull } from '@/controllers/request/RequestController';
import { inventoryController, type StockRow } from '@/controllers/inventory/InventoryController';
import { catalogController, type Catalog } from '@/controllers/reference/CatalogController';
import type { RequestType, StorageType } from '@/models/enums';
import type { ProductionOrder } from '@/models/entities/request/ProductionOrder';
import type { InternalTransfer } from '@/models/entities/request/InternalTransfer';
import type { Outbound } from '@/models/entities/request/Outbound';
import type { ProductionReject } from '@/models/entities/request/ProductionReject';
import { addDays, fmtDate, fmtQty, localDate, round3 } from '@/utils/format';
import { NotFoundPage } from '@/views/pages/shell/NotFoundPage';
import { REQUEST_INFO } from './requestInfo';

type Head = {
  productionId: number | null; productionDate: string | null; requiredAt: string | null; fromWarehouseId: number | null; toWarehouseId: number | null;
  toOrganizationId: number | null; fromStorageType: StorageType | null; remarks: string | null;
};

const REQUIRED: Record<RequestType, Array<keyof Head & string>> = {
  production_order: ['productionId', 'productionDate'], production_return: ['productionId', 'productionDate'],
  production_reject: ['productionId', 'fromStorageType', 'toWarehouseId'], internal_transfer: ['fromWarehouseId', 'toWarehouseId'],
  outbound: ['fromWarehouseId', 'toOrganizationId'],
};

const LABELS = {
  productionId: 'Produksi', productionDate: 'Tanggal produksi', fromStorageType: 'Dari gudang produksi', fromWarehouseId: 'Dari gudang',
  toWarehouseId: 'Ke gudang', toOrganizationId: 'Ke organisasi',
};

interface Line { itemId: number | null; batchId: number | null; amount: number | null; unitOfMeasurementId: number | null; remarks: string | null }

export function RequestFormPage() {
  const { type: slug, id } = useParams();
  const type = requestTypeOfSlug(slug);
  const { data, error } = useQuery(async () => {
    if (!type) return null;
    const [c, stock, orderable, full] = await Promise.all([
      catalogController.load(), inventoryController.stock(), type === 'production_order' ? requestController.orderableItemIds() : Promise.resolve([] as number[]),
      id ? requestController.get(id) : Promise.resolve(null),
    ]);
    return { c, stock, orderable, full };
  }, [slug, id]);
  if (!type) return <NotFoundPage />;
  return <Loaded data={data} error={error}>{d => d && <RequestForm type={type} c={d.c} stock={d.stock} orderable={d.orderable} full={d.full} />}</Loaded>;
}

function RequestForm({ type, c, stock, orderable, full }: { type: RequestType; c: Catalog; stock: StockRow[]; orderable: number[]; full: RequestFull | null }) {
  const { user, can } = useSession();
  const navigate = useNavigate();
  const info = REQUEST_INFO[type];
  const r = full?.request;
  const locationId = user?.locationId ?? 0;
  const productions = [...c.productions.values()].filter(p => p.locationId === locationId);
  const warehouses = c.warehousesAt(locationId);
  const api = useGridRows<Line>((full?.lines ?? []).map(l => ({ id: String(l.id), meta: undefined, data: {
    itemId: l.itemId, batchId: l.batchId, amount: l.amount, remarks: l.remarks,
    unitOfMeasurementId: c.unitsOfItem(l.itemId).find(u => u.code === l.unitCode)?.id ?? null,
  } })));
  const { form } = useAppForm<Head, number>({
    initialValues: {
      productionId: (r as ProductionOrder | undefined)?.productionId ?? productions[0]?.id ?? null,
      productionDate: (r as ProductionOrder | undefined)?.productionDate ?? (type === 'production_order' ? addDays(localDate(), 1) : localDate()),
      requiredAt: (r as ProductionOrder | undefined)?.requiredAt ?? null,
      fromWarehouseId: (r as InternalTransfer | undefined)?.fromWarehouseId ?? warehouses.find(w => w.warehouseType === 'main')?.id ?? null,
      toWarehouseId: (r as InternalTransfer | undefined)?.toWarehouseId ?? (type === 'production_reject' ? warehouses.find(w => w.warehouseType === 'quarantine')?.id ?? null : null),
      toOrganizationId: (r as Outbound | undefined)?.toOrganizationId ?? null,
      fromStorageType: (r as ProductionReject | undefined)?.fromStorageType ?? 'staging',
      remarks: r?.remarks ?? null,
    },
    required: REQUIRED[type],
    save: values => requestController.save(type, r?.id ?? null, { ...values, lines: liveRows(api) }),
    success: r ? 'Permintaan disimpan' : 'Permintaan dibuat',
    onSaved: id => navigate(href.request(type, id), { replace: true }),
  });
  const head = form.values;
  useUnsavedChangesPrompt(form.isDirty || api.isDirty);

  /** Where the batches of the lines are taken from. */
  const sourceWarehouseId = type === 'production_return' ? c.productionWarehouse(head.productionId ?? 0, 'staging')?.id
    : type === 'production_reject' ? c.productionWarehouse(head.productionId ?? 0, head.fromStorageType ?? 'staging')?.id
    : type === 'production_order' ? undefined : head.fromWarehouseId ?? undefined;
  const batchStock = useMemo(() => {
    const byBatch = new Map<number, { batchId: number; label: string; available: number; unit: string }>();
    for (const s of stock) {
      if (s.warehouseId !== sourceWarehouseId) continue;
      const b = byBatch.get(s.batchId) ?? { batchId: s.batchId, label: `${s.batchCode} · ${s.itemCode} ${s.itemName}`, available: 0, unit: s.unitCode };
      b.available = round3(b.available + s.available);
      byBatch.set(s.batchId, b);
    }
    return [...byBatch.values()];
  }, [stock, sourceWarehouseId]);

  const itemOptions = useMemo(() => options([...c.items.values()].filter(i => orderable.includes(i.id)), i => i.id, i => i.label), [c, orderable]);
  const columns = useMemo<GridColumn<Line, undefined>[]>(() => [
    info.batchLines
      ? { field: 'batchId', header: 'Batch', width: 340, editor: 'select', required: true, options: batchStock.map(b => ({ key: b.batchId, label: b.label, description: `tersedia ${fmtQty(b.available, b.unit)}` })) }
      : { field: 'itemId', header: 'Item', width: 320, editor: 'select', required: true, options: itemOptions },
    ...(info.batchLines ? [{ field: 'itemId', header: 'Item', width: 200, value: (row: GridRow<Line, undefined>) => c.itemOfBatch(row.data.batchId)?.label ?? '' } as GridColumn<Line, undefined>] : []),
    { field: 'amount', header: 'Jumlah', width: 120, editor: 'number', precision: 3, min: 0, required: true, align: 'end' },
    { field: 'unitOfMeasurementId', header: 'Satuan', width: 110, editor: 'select', required: true, options: row => (row.data.itemId ? c.unitsOfItem(row.data.itemId).map(u => ({ key: u.id, label: u.code })) : []) },
    ...(info.batchLines ? [computedColumn<Line>({ id: 'available', header: 'Tersedia', width: 140, align: 'end',
      value: (row: GridRow<Line, undefined>) => batchStock.find(b => b.batchId === row.data.batchId)?.available ?? null,
      format: (v: unknown, row: GridRow<Line, undefined>) => (v === null ? '—' : fmtQty(Number(v), c.baseUnitCode(row.data.itemId))) })] : []),
    { field: 'remarks', header: 'Catatan', width: 220, editor: 'text' },
  ], [c, info.batchLines, batchStock, itemOptions]);

  /** A batch line takes its item from the batch; a new item gets its base unit. */
  const normalize = (row: GridRow<Line, undefined>) => {
    const patch: Partial<Line> = {};
    const itemId = info.batchLines ? c.itemOfBatch(row.data.batchId)?.id ?? null : row.data.itemId;
    if (itemId !== row.data.itemId) patch.itemId = itemId;
    if (itemId && (!row.data.unitOfMeasurementId || !c.unitsOfItem(itemId).some(u => u.id === row.data.unitOfMeasurementId))) patch.unitOfMeasurementId = c.item(itemId)?.unitOfMeasurementId ?? null;
    return Object.keys(patch).length ? updateRowData(row, patch) : row;
  };

  const productionOptions = options(productions, p => p.id, p => `${p.code} · ${p.name}`);
  const warehouseOptions = options(warehouses, w => w.id, w => `${w.code} · ${w.name}`);

  return (
    <>
      <PageHeader title={r ? `Ubah ${r.documentNumber}` : `${info.title} baru`} crumbs={[{ label: 'Permintaan' }, { label: info.title, to: href.requests(type) }, { label: r ? r.documentNumber : 'Baru' }]}
        subtitle={info.subtitle} />
      {!can(REQUEST_PERMISSION[type]) && <div style={{ marginBottom: 16 }}><Alert tone="info" title="Persona ini tidak bisa membuat permintaan ini">Ganti persona di bilah atas.</Alert></div>}
      <div className="stack">
        <Card title="Permintaan">
          <Form form={form} columns={2} errorSummary errorSummaryTitle="Periksa isian berikut sebelum menyimpan" labels={LABELS}>
            {(type === 'production_order' || type === 'production_return' || type === 'production_reject') && (
              <Choice<number> label="Produksi" options={productionOptions} {...form.field('productionId')} />
            )}
            {(type === 'production_order' || type === 'production_return') && (
              <DatePicker label="Tanggal produksi" {...form.field('productionDate')} />
            )}
            {type === 'production_order' && <TimePicker label="Dibutuhkan jam" helpText="Jam material harus ada di staging" {...form.field('requiredAt')} />}
            {type === 'production_reject' && (
              <Choice<StorageType> label="Dari gudang produksi" {...form.field('fromStorageType')}
                options={[{ key: 'staging', label: 'Staging' }, { key: 'return', label: 'Retur' }]} />
            )}
            {(type === 'internal_transfer' || type === 'outbound') && (
              <Choice<number> label="Dari gudang" options={warehouseOptions} {...form.field('fromWarehouseId')} />
            )}
            {(type === 'internal_transfer' || type === 'production_reject') && (
              <Choice<number> label="Ke gudang" {...form.field('toWarehouseId')} options={type === 'production_reject' ? warehouseOptions.filter(o => c.warehouse(o.key)?.warehouseType === 'quarantine') : warehouseOptions.filter(o => o.key !== head.fromWarehouseId)} />
            )}
            {type === 'outbound' && (
              <Choice<number> label="Ke organisasi" {...form.field('toOrganizationId')} options={options([...c.organizations.values()].filter(o => o.id !== locationId && !o.isDeleted), o => o.id, o => `${o.code} · ${o.name}`)} />
            )}
            <Wide><TextArea label="Catatan" autoGrow {...form.field('remarks')} /></Wide>
          </Form>
          {info.batchLines && <p className="meta" style={{ marginTop: 12 }}>{sourceWarehouseId ? `Batch diambil dari ${c.warehouseLabel(sourceWarehouseId)} (${batchStock.length} batch tersedia).` : 'Pilih gudang asal dulu.'}</p>}
          {type === 'production_order' && <p className="meta" style={{ marginTop: 12 }}>Hanya item yang boleh dipesan jobdesk Anda ({orderable.length} item). Tanggal produksi: {fmtDate(head.productionDate)}.</p>}
        </Card>
        <Card title="Baris" note={info.batchLines ? 'Satu baris per batch' : 'Satu baris per item; batch dipilih gudang saat alokasi'} flush>
          <LineEditor<Line> api={api} columns={columns} normalize={normalize} label="Baris permintaan"
            newRow={() => ({ itemId: null, batchId: null, amount: null, unitOfMeasurementId: null, remarks: null })} emptyText="Belum ada baris. Klik Tambah baris." />
        </Card>
      </div>
      <ActionsBar>
        <span className="meta grow">{liveRows(api).length} baris · setelah disimpan, atasan Anda menandatangani permintaan ini</span>
        <Btn onClick={() => navigate(r ? href.request(type, r.id) : href.requests(type))}>Batal</Btn>
        <Btn type="submit" form={form.id} variant="primary" icon="save" loading={form.isSubmitting} disabled={!can(REQUEST_PERMISSION[type])}>{r ? 'Simpan perubahan' : 'Simpan permintaan'}</Btn>
      </ActionsBar>
    </>
  );
}
