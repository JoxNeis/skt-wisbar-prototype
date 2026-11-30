import type { PlottingSourceHeaderType } from '@/models/enums';
import { href } from '@/views/app/links';

/** The page of the document the goods come from. */
export const sourceHref = (type: PlottingSourceHeaderType, id: number) => (type === 'incoming' ? href.incoming(id) : href.document(id));
