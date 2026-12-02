// Domain enums, one per database ENUM column. The values are exactly the database values.
// (TypeScript `enum` is not used: the project compiles with erasableSyntaxOnly.)

export const USER_STATUSES = ['active', 'inactive', 'suspended'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const USER_ROLES = ['super_admin', 'admin', 'site_admin', 'normal'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const LOGIN_OUTCOMES = ['success', 'invalid_credentials', 'wrong_password', 'account_locked', 'account_inactive'] as const;
export type LoginOutcome = (typeof LOGIN_OUTCOMES)[number];

export const PASSWORD_CHANGE_REASONS = ['self_service', 'administrative_reset', 'forced_rotation', 'recovery'] as const;
export type PasswordChangeReason = (typeof PASSWORD_CHANGE_REASONS)[number];

export const ORGANIZATION_TYPES = ['location', 'vendor'] as const;
export type OrganizationType = (typeof ORGANIZATION_TYPES)[number];

export const VENDOR_TYPES = ['supplier', 'contractor', 'logistics'] as const;
export type VendorType = (typeof VENDOR_TYPES)[number];

export const LOCATION_TYPES = ['inhouse', 'tpo'] as const;
export type LocationType = (typeof LOCATION_TYPES)[number];

export const TIME_ZONES = ['wib', 'wita', 'wit'] as const;
export type TimeZoneCode = (typeof TIME_ZONES)[number];

export const UNIT_TYPES = ['length', 'volume', 'mass', 'count'] as const;
export type UnitType = (typeof UNIT_TYPES)[number];

export const QUALITY_STATUSES = ['released', 'on_hold', 'rejected'] as const;
export type QualityStatus = (typeof QUALITY_STATUSES)[number];

export const FACILITY_TYPES = ['warehouse', 'production'] as const;
export type FacilityType = (typeof FACILITY_TYPES)[number];

export const WAREHOUSE_TYPES = ['main', 'production', 'quarantine'] as const;
export type WarehouseType = (typeof WAREHOUSE_TYPES)[number];

export const STORAGE_TYPES = ['staging', 'return'] as const;
export type StorageType = (typeof STORAGE_TYPES)[number];

export const BIN_TYPES = ['buffer', 'storage', 'staging', 'quarantine'] as const;
export type BinType = (typeof BIN_TYPES)[number];

export const ATTACHMENT_FILE_TYPES = ['image', 'document', 'other'] as const;
export type AttachmentFileType = (typeof ATTACHMENT_FILE_TYPES)[number];

/** transaction_headers.transaction_header_type */
export const HEADER_TYPES = [
  'production_order', 'production_return', 'internal_transfer', 'outbound', 'production_reject',
  'stock_movement', 'picking', 'put_away', 'item_reclassification', 'stock_reversal',
  'incoming', 'handover', 'production_group_usage', 'delivery_note',
] as const;
export type HeaderType = (typeof HEADER_TYPES)[number];

export const REQUEST_TYPES = ['production_order', 'production_return', 'internal_transfer', 'outbound', 'production_reject'] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];

/** Header types whose lines change bin stock (children of stock_movements). */
export const STOCK_HEADER_TYPES = ['stock_movement', 'picking', 'put_away', 'item_reclassification', 'stock_reversal'] as const;
export type StockHeaderType = (typeof STOCK_HEADER_TYPES)[number];

/** transactions.transaction_type */
export const LINE_TYPES = [
  'delivery_note_detail', 'incoming_detail', 'weighing', 'request_detail', 'stock_movement_detail', 'picking_detail',
  'put_away_detail', 'stock_reversal_detail', 'handover_detail', 'production_group_usage_detail',
  'production_group_reject', 'production_group_waste', 'production_group_return',
] as const;
export type LineType = (typeof LINE_TYPES)[number];

export const DOCUMENT_STATUSES = ['unsigned', 'signed', 'reversed'] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const SIGN_OFF_DECISIONS = ['signed', 'rejected'] as const;
export type SignOffDecision = (typeof SIGN_OFF_DECISIONS)[number];

export const MOVEMENT_TYPES = ['in', 'out'] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

export const ACCEPTANCES = ['accepted', 'rejected'] as const;
export type Acceptance = (typeof ACCEPTANCES)[number];

export const REQUEST_STATUSES = ['open', 'in_progress', 'completed', 'cancelled'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const RESERVATION_TYPES = ['allocation', 'plotting'] as const;
export type ReservationType = (typeof RESERVATION_TYPES)[number];

export const ALLOCATION_STATUSES = ['reserved', 'picked', 'released'] as const;
export type AllocationStatus = (typeof ALLOCATION_STATUSES)[number];

export const PLOTTING_STATUSES = ['planned', 'put_away', 'cancelled'] as const;
export type PlottingStatus = (typeof PLOTTING_STATUSES)[number];

/** plottings.source_transaction_type */
export const PLOTTING_SOURCE_LINE_TYPES = ['incoming_detail', 'handover_detail', 'production_group_return'] as const;
export type PlottingSourceLineType = (typeof PLOTTING_SOURCE_LINE_TYPES)[number];

/** plottings.source_header_type and put_aways.source_header_type */
export const PLOTTING_SOURCE_HEADER_TYPES = ['incoming', 'handover', 'production_group_usage'] as const;
export type PlottingSourceHeaderType = (typeof PLOTTING_SOURCE_HEADER_TYPES)[number];

export const LOG_OUTCOMES = ['success', 'failure', 'denied'] as const;
export type LogOutcome = (typeof LOG_OUTCOMES)[number];

export const LOG_SEVERITIES = ['debug', 'info', 'warning', 'error', 'critical'] as const;
export type LogSeverity = (typeof LOG_SEVERITIES)[number];

export const isRequestType = (t: string): t is RequestType => (REQUEST_TYPES as readonly string[]).includes(t);
export const isStockHeaderType = (t: string): t is StockHeaderType => (STOCK_HEADER_TYPES as readonly string[]).includes(t);
