import { Card, PageHeader } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { StatusTag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { DataTable } from '@/views/components/ListGrid';
import { useCommand, useQuery } from '@/views/components/hooks';
import { useSession } from '@/views/app/SessionProvider';
import { accountController, type AttemptRow, type LockRow, type SessionRow } from '@/controllers/account/AccountController';
import { fmtDateTime } from '@/utils/format';

export function SessionsPage() {
  const { can, user } = useSession();
  const { run } = useCommand();
  const { data, error, reload } = useQuery(() => accountController.sessions());
  return (
    <>
      <PageHeader title="Sesi dan login" crumbs={[{ label: 'Akun dan akses' }, { label: 'Sesi dan login' }]}
        subtitle="Sesi yang aktif, percobaan login, dan akun yang terkunci (5 kali salah password dalam 15 menit)." />
      <Loaded data={data} error={error}>{d => (
        <div className="stack">
          <Card title="Akun terkunci" flush>
            <DataTable<LockRow> rows={d.locks} rowKey={l => l.userId} label="Akun terkunci" emptyText="Tidak ada akun yang terkunci."
              columns={[
                { key: 'username', header: 'Username', width: 200, code: true },
                { key: 'lockedUntil', header: 'Terkunci sampai', width: 180, value: l => fmtDateTime(l.lockedUntil) },
                { key: 'act', header: '', width: 140, sortable: false, render: l => can('account.manage') && (
                  <Btn size="sm" icon="lock_open" onClick={async () => { if (await run(() => accountController.unlock(l.userId), `${l.username} dibuka`) !== null) reload(); }}>Buka kunci</Btn>
                ) },
              ]} />
          </Card>
          <Card title="Sesi" note="100 terbaru" flush>
            <DataTable<SessionRow> rows={d.sessions} rowKey={s => s.id} label="Sesi"
              columns={[
                { key: 'userName', header: 'User', width: 180 },
                { key: 'device', header: 'Perangkat', width: 170, code: true },
                { key: 'issuedAt', header: 'Mulai', width: 150, value: s => fmtDateTime(s.issuedAt) },
                { key: 'expiresAt', header: 'Berakhir', width: 150, value: s => fmtDateTime(s.revokedAt ?? s.expiresAt) },
                { key: 'active', header: 'Status', width: 130, render: s => <StatusTag kind="active" value={s.active} text={s.active ? 'Aktif' : s.revokedAt ? 'Dicabut' : 'Kedaluwarsa'} /> },
                { key: 'act', header: '', width: 110, sortable: false, render: s => s.active && can('account.manage') && s.userName !== user?.name && (
                  <Btn size="sm" variant="ghost" icon="logout" onClick={async () => { if (await run(() => accountController.revokeSession(s.id), 'Sesi dicabut') !== null) reload(); }}>Cabut</Btn>
                ) },
              ]} />
          </Card>
          <Card title="Percobaan login" note="100 terbaru" flush>
            <DataTable<AttemptRow> rows={d.attempts} rowKey={a => a.id} label="Percobaan login"
              columns={[
                { key: 'attemptedAt', header: 'Waktu', width: 160, value: a => fmtDateTime(a.attemptedAt) },
                { key: 'attemptedUsername', header: 'Username', width: 200, code: true },
                { key: 'outcome', header: 'Hasil', width: 170, render: a => <StatusTag kind="login" value={a.outcome} /> },
              ]} />
          </Card>
        </div>
      )}</Loaded>
    </>
  );
}
