// Reads the two printed labels the scanner sees (docs: data_process/scanning_barcode.md).
//
// Box label: ITEM|BATCH|PRODUCTION DATE|BOX NO|AMOUNT|UNIT, e.g. "ITM-6001|COC-2611|20261020|007|25|kg".
//   Saved to: batches.batch_code, batches.production_date (→ expiry_date with the shelf life), the box number
//   (counted per line, never twice on one document) and the line amount + unit.
//   Typing just "ITEM|BATCH" or the batch code also works when no scanner is at hand.
// Bin label: the bin code (warehouse_bins.code, unique within the warehouse), e.g. "A-01-1".
export interface BoxLabel {
  raw: string;
  itemCode: string | null;
  batchCode: string;
  productionDate: string | null;
  boxNumber: string | null;
  amount: number | null;
  unitCode: string | null;
}

const toIsoDate = (s: string) => (/^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);

export const BarcodeManager = {
  parseBoxLabel(code: string): BoxLabel | null {
    const raw = code.trim();
    if (!raw) return null;
    const parts = raw.split('|').map(p => p.trim());
    if (parts.length === 1) return { raw, itemCode: null, batchCode: parts[0], productionDate: null, boxNumber: null, amount: null, unitCode: null };
    const [itemCode, batchCode, date, box, amount, unit] = parts;
    if (!batchCode) return null;
    const n = amount ? Number(amount.replace(',', '.')) : NaN;
    return {
      raw, itemCode: itemCode || null, batchCode,
      productionDate: date ? toIsoDate(date) : null,
      boxNumber: box || null,
      amount: Number.isFinite(n) && n > 0 ? n : null,
      unitCode: unit || null,
    };
  },

  /** A box label as printed (used to show demo labels to scan). */
  formatBoxLabel(itemCode: string, batchCode: string, productionDate: string | null, boxNumber: number, amount: number, unitCode: string): string {
    return [itemCode, batchCode, (productionDate ?? '').replace(/-/g, ''), String(boxNumber).padStart(3, '0'), String(amount), unitCode].join('|');
  },

  /** Whether a scanned box label is for this batch (and item, when the label names one). */
  labelMatches(label: BoxLabel, itemCode: string, batchCode: string): boolean {
    return label.batchCode.toLowerCase() === batchCode.toLowerCase() && (!label.itemCode || label.itemCode.toLowerCase() === itemCode.toLowerCase());
  },

  sameBin(scanned: string, binCode: string): boolean {
    return scanned.trim().toLowerCase() === binCode.trim().toLowerCase();
  },
};
