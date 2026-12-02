import { useMemo } from 'react';
import { DataGrid, toGridRows, type GridColumn, type GridRow } from 'enterract';
import { Card, PageHeader } from '@/views/components/layout';
import { Loaded } from '@/views/components/feedback';
import { DataTable } from '@/views/components/ListGrid';
import { useCommand, useQuery } from '@/views/components/hooks';
import { useSession } from '@/views/app/SessionProvider';
import { accountController, type PermissionMatrix } from '@/controllers/account/AccountController';
import { PERMISSIONS } from '@/models/PermissionCode';
import { fmtDate } from '@/utils/format';

const GROUP_OF = new Map<string, string>(PERMISSIONS.map(p => [p.code, p.group]));

/** One row per permission; one checkbox column per jobdesk (`j<id>`). */
type MatrixRow = Record<string, unknown> & { permissionId: number; name: string; group: string };

export function PermissionsPage() {
  const { can } = useSession();
  const { data, error, reload } = useQuery(() => accountController.matrix());
  return (
    <>
      <PageHeader title="Permission jobdesk" crumbs={[{ label: 'Akun dan akses' }, { label: 'Permission jobdesk' }]}
        subtitle="Permission efektif = permission semua jobdesk yang berlaku hari ini di lokasi itu + permission tambahan karyawan. Menandatangani bukan permission: atasan pembuat yang menandatangani." />
      <Loaded data={data} error={error}>{m => (
        <div className="stack">
          <Card title="Matriks" note={can('account.manage') ? 'Centang sel untuk memberi atau mencabut (klik atau Spasi; berlaku mulai hari ini)' : 'Hanya baca'} flush>
            <Matrix m={m} editable={can('account.manage')} onChanged={reload} />
          </Card>
          <Card title="Permission tambahan karyawan" note="employee_permissions: untuk satu karyawan, di satu lokasi, dalam rentang tanggal" flush>
            <DataTable<PermissionMatrix['extra'][number]> rows={m.extra} rowKey={e => e.id} label="Permission tambahan karyawan"
              columns={[
                { key: 'employeeName', header: 'Karyawan', width: 180 },
                { key: 'permissionName', header: 'Permission', width: 300 },
                { key: 'locationName', header: 'Lokasi', width: 180 },
                { key: 'validFrom', header: 'Berlaku', width: 220, value: e => `${fmtDate(e.validFrom)} – ${e.validUntil ? fmtDate(e.validUntil) : 'seterusnya'}` },
              ]} />
          </Card>
        </div>
      )}</Loaded>
    </>
  );
}

function Matrix({ m, editable, onChanged }: { m: PermissionMatrix; editable: boolean; onChanged: () => void }) {
  const { run } = useCommand();
  const rows = useMemo(() => toGridRows<MatrixRow, undefined>(m.permissions.map(p => ({
    id: String(p.id), meta: undefined,
    data: { permissionId: p.id, name: `${p.name} (${p.code})`, group: GROUP_OF.get(p.code) ?? '', ...Object.fromEntries(m.jobdesks.map(j => [`j${j.id}`, !!m.grants[`${j.id}:${p.id}`]])) },
  }))), [m]);
  const columns = useMemo<GridColumn<MatrixRow, undefined>[]>(() => [
    { field: 'name', header: 'Permission', width: 340, frozen: true },
    { field: 'group', header: 'Kelompok', width: 130 },
    ...m.jobdesks.map(j => ({ field: `j${j.id}`, header: j.code, label: j.name, width: 96, editor: 'checkbox' as const, align: 'center' as const, readOnly: !editable })),
  ], [m, editable]);

  /** A checkbox cell changed: grant or end that permission for that jobdesk. */
  const onRowsChange = async (next: GridRow<MatrixRow, undefined>[]) => {
    for (const row of next) {
      const before = rows.find(r => r.id === row.id);
      for (const j of m.jobdesks) {
        const k = `j${j.id}`;
        if (before && before.data[k] !== row.data[k]) {
          if (await run(() => accountController.toggleGrant(j.id, row.data.permissionId), row.data[k] ? 'Permission diberikan' : 'Permission dicabut') !== null) onChanged();
          return;
        }
      }
    }
  };
  return <DataGrid<MatrixRow, undefined> rows={rows} columns={columns} onRowsChange={onRowsChange} editable={editable} showStatusColumn={false} height="calc(100vh - 320px)" aria-label="Matriks permission" />;
}
