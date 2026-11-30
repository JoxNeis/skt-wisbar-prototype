import { SoftDeletableEntity } from '@/models/base/Model';

/** user_admin_sites: locations a site_admin user administers. */
export class UserAdminSite extends SoftDeletableEntity {
  static override readonly resource: string = 'user_admin_sites';
  userId = 0;
  locationId = 0;
}
