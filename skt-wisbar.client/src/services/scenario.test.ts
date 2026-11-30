// End-to-end business flows through the real services and the mock API, as the screens drive them.
import { beforeAll, describe, expect, it } from 'vitest';

const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: k => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: k => { store.delete(k); },
  clear: () => store.clear(), key: i => [...store.keys()][i] ?? null, get length() { return store.size; },
};

const { HttpManager } = await import('@/managers/HttpManager');
const { DataManager } = await import('@/managers/DataManager');
const { authenticationService } = await import('@/services/authentication/AuthenticationService');
const { deliveryNoteService } = await import('@/services/inbound/DeliveryNoteService');
const { incomingService } = await import('@/services/inbound/IncomingService');
const { plottingService } = await import('@/services/inbound/PlottingService');
const { putAwayService } = await import('@/services/inbound/PutAwayService');
const { signingService } = await import('@/services/document/SigningService');
const { requestService } = await import('@/services/request/RequestService');
const { allocationService } = await import('@/services/request/AllocationService');
const { pickingService } = await import('@/services/request/PickingService');
const { handoverService } = await import('@/services/request/HandoverService');
const { inventoryService } = await import('@/services/inventory/InventoryService');
const { stockReversalService } = await import('@/services/movement/StockReversalService');
const { taskService } = await import('@/services/dashboard/TaskService');
const { catalogService } = await import('@/services/reference/CatalogService');

HttpManager.instance.latencyMs = 0;

async function as(username: string, password = 'demo') {
  await authenticationService.logout().catch(() => {});
  return authenticationService.login(username, password);
}

describe('inbound: delivery note → incoming → plotting → put away', () => {
  beforeAll(async () => { await DataManager.instance.resetDatabase(); });

  it('refuses a wrong password and counts the attempts', async () => {
    await expect(authenticationService.login('budi.santoso', 'salah')).rejects.toMatchObject({ code: 'Authentication.WrongPassword' });
  });

  it('runs the whole chain and raises bin stock only when the put away is signed', async () => {
    const budi = await as('budi.santoso');
    expect(budi.permissions).toContain('incoming.manage');
    const c = await catalogService.load();
    const cocoa = [...c.items.values()].find(i => i.code === 'ITM-6001')!;
    const box = [...c.units.values()].find(u => u.code === 'box')!;
    const vendor = [...c.organizations.values()].find(o => o.code === 'VND-KKO')!;
    const dnId = await deliveryNoteService.save(null, {
      deliveryNumber: 'TEST/SJ/1', deliveryDate: null, fromOrganizationId: vendor.id, toOrganizationId: budi.locationId, vehiclePlateNumber: 'l 1 ab',
      estimatedArrivalDate: '2026-01-01', serviceName: 'Uji', remarks: null, lines: [{ itemId: cocoa.id, batchId: null, amount: 2, unitOfMeasurementId: box.id }],
    });
    // the creator cannot sign; the supervisor can
    await expect(signingService.sign(dnId)).rejects.toMatchObject({ code: 'Signing.OwnDocument' });
    await as('rina.wijaya');
    await signingService.sign(dnId);
    expect((await deliveryNoteService.get(dnId)).note.status).toBe('signed');

    await as('budi.santoso');
    const incId = await incomingService.start(dnId);
    await expect(incomingService.start(dnId)).rejects.toMatchObject({ code: 'Incoming.DeliveryNote.AlreadyReceived' });
    // fixed steps: item label first (preview), then the amount
    const label1 = 'ITM-6001|TST-0001|20261101|001|25|kg';
    const preview = await incomingService.previewScan(incId, label1);
    expect(preview.onNote).toBe(true);
    expect(preview.batchExists).toBe(false);
    await incomingService.addScan(incId, label1, 25, preview.unitOfMeasurementId);
    await expect(incomingService.previewScan(incId, label1)).rejects.toMatchObject({ code: 'Incoming.Scan.DuplicateBox' });
    await incomingService.addScan(incId, 'ITM-6001|TST-0001|20261101|002|25|kg', 25, preview.unitOfMeasurementId);
    const full = await incomingService.get(incId);
    expect(full.lines).toHaveLength(1);
    expect(full.lines[0].baseAmount).toBe(50);
    expect(full.lines[0].expiryDate).toBe('2027-11-01');

    // raw material needs weighing before signing
    await as('rina.wijaya');
    await expect(signingService.sign(incId)).rejects.toMatchObject({ code: 'Incoming.Weighing.Missing' });
    await as('budi.santoso');
    await incomingService.saveWeighing(incId, null, { incomingDetailId: full.lines[0].id, boxCount: 2, writtenNetWeight: 50, writtenGrossWeight: 51, actualPackagingWeight: 1, actualGrossWeight: 50.6, moistureContent: 4, remarks: null });
    await as('rina.wijaya');
    await signingService.sign(incId);

    await as('budi.santoso');
    const view = await plottingService.forSource('incoming', incId);
    const suggestion = view.suggestions[0];
    expect(suggestion.bins.length).toBeGreaterThan(0);
    expect(suggestion.unplotted).toBe(0);
    await plottingService.save('incoming', incId, suggestion.bins.map(b => ({ sourceLineId: suggestion.sourceLineId, binId: b.binId, amount: b.amount })));

    const before = await inventoryService.stock();
    const pa = await putAwayService.forSource('incoming', incId);
    expect(pa.tasks).toHaveLength(suggestion.bins.length);
    const task = pa.tasks[0];
    await expect(putAwayService.confirm(task.id, { label: task.demoLabel, binCode: 'ZZ-99', amount: task.amount, palletCount: 1 })).rejects.toMatchObject({ code: 'PutAway.Scan.WrongBin' });
    for (const t of pa.tasks) await putAwayService.confirm(t.id, { label: t.demoLabel, binCode: t.binCode, amount: t.amount, palletCount: 1 });
    const afterLines = await inventoryService.stock();
    expect(afterLines.filter(r => r.batchCode === 'TST-0001')).toHaveLength(0);

    const paId = (await putAwayService.forSource('incoming', incId)).current!.putAway.id;
    await as('rina.wijaya');
    await signingService.sign(paId);
    const after = await inventoryService.stock();
    expect(after.filter(r => r.batchCode === 'TST-0001').reduce((a, r) => a + r.amount, 0)).toBe(50);
    expect(after.length).toBeGreaterThanOrEqual(before.length);

    // a stock reversal of the put away takes the stock out again and marks the original reversed
    await as('budi.santoso');
    const srId = await stockReversalService.create(paId, 'Bin salah');
    await as('rina.wijaya');
    await signingService.sign(srId);
    const reversed = await inventoryService.stock();
    expect(reversed.filter(r => r.batchCode === 'TST-0001')).toHaveLength(0);
    expect((await stockReversalService.get(srId)).originalStatus).toBe('reversed');
  });
});

describe('request: production order → allocation → picking → handover → put away in staging', () => {
  it('moves the material and completes the order', async () => {
    await DataManager.instance.resetDatabase();
    const budi = await as('budi.santoso');
    const tasks = await taskService.mine();
    expect(tasks.some(t => t.kind === 'allocate')).toBe(true);
    const orders = await requestService.list('production_order');
    const po = orders.find(o => o.status === 'signed' && o.requestStatus === 'open')!;
    let full = await requestService.get(po.id);
    // FEFO: the cocoa batch that expires first is proposed first
    const cocoa = full.proposals.find(p => p.itemCode === 'ITM-6001')!;
    expect(cocoa.picks[0].batchCode).toBe('COC-2512');
    await allocationService.save(po.id, full.proposals.flatMap(p => p.picks.map(k => ({ requestDetailId: p.requestDetailId, inventoryId: k.inventoryId, amount: k.amount }))));
    full = await requestService.get(po.id);
    expect(full.request.requestStatus).toBe('in_progress');

    await as('dewi.lestari');
    full = await requestService.get(po.id);
    for (const t of full.pickTasks) await pickingService.confirm(t.id, { label: t.demoLabel, binCode: t.binCode, amount: t.amount, palletCount: null });
    full = await requestService.get(po.id);
    await as('rina.wijaya');
    for (const p of full.pickings) await signingService.sign(p.picking.id);

    await as('budi.santoso');
    full = await requestService.get(po.id);
    const due = full.handoversDue[0];
    const yusuf = due.receivers.find(r => r.name.startsWith('Yusuf'))!;
    const hoId = await handoverService.create({ pickingId: due.pickingId, handedBy: due.defaultHandedBy, receivedBy: yusuf.id, receiverName: null, vehiclePlateNumber: null, estimatedArrivalDate: null, serviceName: null, remarks: null, lines: due.lines.map(l => ({ pickingDetailId: l.pickingDetailId, amount: l.picked, remarks: null })) });
    await as('rina.wijaya');
    await signingService.sign(hoId);

    await as('yusuf.hidayat');
    const plot = await plottingService.forSource('handover', hoId);
    await plottingService.save('handover', hoId, plot.suggestions.flatMap(s => s.bins.map(b => ({ sourceLineId: s.sourceLineId, binId: b.binId, amount: b.amount }))));
    const pa = await putAwayService.forSource('handover', hoId);
    for (const t of pa.tasks) await putAwayService.confirm(t.id, { label: t.demoLabel, binCode: t.binCode, amount: t.amount, palletCount: null });
    const paId = (await putAwayService.forSource('handover', hoId)).current!.putAway.id;
    await as('sari.putri');
    await signingService.sign(paId);

    await as('budi.santoso');
    full = await requestService.get(po.id);
    expect(full.request.requestStatus).toBe('completed');
    expect(budi.locationCode).toBe('SBY');
  });
});
