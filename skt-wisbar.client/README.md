# WISBAR client (front-end prototype)

Warehouse and production prototype for WISBAR. It runs entirely in the browser: there is no backend.
Every `/api` call is answered by an in-browser mock server backed by a mock MySQL database
that is saved in `localStorage`. The UI is in Bahasa Indonesia. Floor terms (Bin, Batch, Put away,
Picking, Handover, Plotting) stay as the staff use them.

## Run

```bash
npm install
npm run dev        # https://localhost:<port> (http if no dev certificate can be made)
npm test           # data and end-to-end business scenarios (vitest)
npm run build      # static build in dist/; opens from a plain folder (base './', hash routes)
npm run lint
npm run typecheck
```

To sign in, use a demo account from the sign-in page: `admin` / `admin123`, or any other account with password `demo`.
The amber **Lihat sebagai** select in the top bar switches between personas.
**Reset data demo** in the user menu goes back to the seeded data.

## Architecture (mirrors the backend)

| Layer | Folder | Role |
| --- | --- | --- |
| View | `src/views` | Pages (`pages/`), the app shell (`app/`) and shared components (`components/`), built on [enterract](https://www.npmjs.com/package/enterract) |
| Controller | `src/controllers` | Takes user input, checks its format (`ValidationManager.parse*`), and calls one service method |
| Service | `src/services` | Business rules: signing, plotting, FEFO/FIFO allocation, scans, stock effects, permissions |
| Manager | `src/managers` | HTTP (`HttpManager`), data access/DAO (`DataManager`), validation, session, barcode, crypto, messages |
| Model | `src/models` | One TypeScript class per table, with the same inheritance as the database (CTI), e.g. `PutAway → StockMovement → TransactionHeader` |
| Mock | `src/mock` | The REST router and the database: CTI joins, NOT NULL/ENUM/UNIQUE checks, generated columns, soft delete and transactions. The schema is generated from `database/mysql/schemas` by `npm run schema` |

Errors use dotted message codes (for example `Incoming.DeliveryNote.AlreadyReceived`), the same as the backend.
`MessageManager` turns each code into Indonesian text.

## enterract in the views

The UI is built on enterract components. They are themed to the WISBAR look in
`src/styles/theme.css` (form controls, overlays, tabs, grids) and `src/styles/theme-components.css` (the rest).

| What | enterract |
| --- | --- |
| Cards, dashboard tiles, KPI strip | `Panel`, `Widget`, `KpiCard`, `ProgressBar` |
| Page trail, list views, status tags, stage tracker | `Breadcrumb`, `QuickFilter`, `StatusBadge`, `WorkflowStages` |
| Forms | `Form` + `useForm` (`views/components/appForm.ts`), with save errors shown on their fields |
| Lists and read-only tables | `DataGrid` (`ListGrid` / `DataTable`) |
| Document lines | Editable `DataGrid` + `useGridRows` (`LineEditor`); drop-down cells use a searchable `ComboBox` editor |
| Top bar | `AutoComplete` search, `Select` (location, persona), `IconButton` + `Badge` (tasks), `MenuButton` (user menu) |

Some enterract components render fixed English text: `ApprovalPanel`, `ActionBar`, `AttachmentList`/`FileUpload`, and the
reason prompt of `ConfirmDialog`. Because the UI is Indonesian only, signing, attachments and confirmations that need a
reason are composed from `Panel`, `Alert`, `Button` and `Dialog` instead.

## Business rules worth knowing

- **Signing:** only the creator's supervisor can sign or reject a document. A rejection needs a reason and keeps the draft. Signing a stock document (put away, picking, pindah bin, reklasifikasi, stock reversal) changes bin stock.
- **Scanning follows fixed steps.**
  - Put away and picking: 1. item label → 2. bin → 3. amount.
  - Pindah bin: item label → bin asal → bin tujuan → amount.
  - Incoming count and day-sheet usage: item label → amount.
  - A scan in the wrong step is refused with a hint.
- **Plotting** proposes bins in `sort_sequence` order, within the room left (designation maximum − stock − planned).
- **Allocation** proposes stock by FEFO, then FIFO, from released, unexpired batches.
- **Box labels** look like `ITEM|BATCH|YYYYMMDD|BOX|AMOUNT|UNIT`. The prototype shows **Simulasi scan** buttons with the labels a scanner would read.
