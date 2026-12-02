import { describe, expect, it } from 'vitest';
import { MockDatabase } from './database';
import { seedDatabase } from './seed';

describe('seed data', () => {
  const db = new MockDatabase(seedDatabase);

  it('keeps every bin inventory equal to the sum of its signed stock lines', () => {
    const signed = new Set(db.select('transaction_headers').filter(h => h.status === 'signed').map(h => h.id));
    const lines = db.select('stock_movement_details').filter(l => signed.has(l.transaction_header_id));
    for (const inv of db.select('warehouse_bin_inventories')) {
      const total = lines.filter(l => l.warehouse_bin_inventory_id === inv.id).reduce((a, l) => a + (l.type === 'in' ? 1 : -1) * Number(l.amount), 0);
      expect(Number(inv.current_amount)).toBeCloseTo(total, 3);
      expect(Number(inv.current_amount)).toBeGreaterThanOrEqual(0);
    }
  });

  it('joins CTI chains and keeps the request status apart from the document status', () => {
    const po = db.select('production_orders').find(r => r.request_status === 'open')!;
    expect(po.status).toBe('signed');
    expect(po.transaction_header_type).toBe('production_order');
    expect(String(po.document_number)).toMatch(/^PO\d{6}\d{4}$/);
  });

  it('enforces one active incoming per delivery note', () => {
    const inc = db.select('incomings')[0];
    expect(() => db.insert('incomings', { ...inc, id: undefined, uuid: undefined, document_number: 'X-1' })).toThrow('Database.Duplicate');
  });

  it('fills the line discriminators of every table in the chain', () => {
    const pd = db.select('put_away_details')[0];
    const tx = db.get('transactions', Number(pd.id))!;
    expect(tx.transaction_type).toBe('put_away_detail');
    expect(tx.transaction_header_type).toBe('put_away');
  });
});
