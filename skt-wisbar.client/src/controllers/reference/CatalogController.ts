// Master data for pickers and labels.
import { catalogService } from '@/services/reference/CatalogService';
import type { Catalog, Person } from '@/services/reference/Catalog';

export type { Catalog, Person };

export class CatalogController {
  load(): Promise<Catalog> {
    return catalogService.load();
  }
}

export const catalogController = new CatalogController();
