import { Tag } from '@/views/components/Tag';
import type { BinType } from '@/models/enums';

export function BinBadge({ binType }: { binType: BinType }) {
  if (binType === 'quarantine') return <Tag hue="danger" icon="gpp_bad">Karantina</Tag>;
  if (binType === 'staging') return <Tag hue="teal" icon="factory">Staging</Tag>;
  if (binType === 'buffer') return <Tag hue="neutral" icon="pallet">Buffer</Tag>;
  return <Tag hue="info" icon="south">Storage</Tag>;
}
