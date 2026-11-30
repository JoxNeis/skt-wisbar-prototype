import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { Alert, Form, TextField, useForm } from 'enterract';
import { Icon } from '@/views/components/Icon';
import { Btn } from '@/views/components/Btn';
import { DataTable } from '@/views/components/ListGrid';
import { useSession } from '@/views/app/SessionProvider';
import { authenticationController, type Persona } from '@/controllers/authentication/AuthenticationController';
import { MessageManager } from '@/managers/MessageManager';
import { AppError } from '@/managers/AppError';
import s from './login.module.css';

export function LoginPage() {
  const { user, signedIn } = useSession();
  const navigate = useNavigate();
  const [error, setError] = useState<AppError | null>(null);
  // the sign-in form: enterract useForm; a refused login is shown above the fields
  const form = useForm<{ username: string | null; password: string | null }>({
    initialValues: { username: 'admin', password: null },
    required: ['username', 'password'],
    requiredMessage: () => 'Wajib diisi',
    onSubmit: async values => {
      setError(null);
      try {
        signedIn(await authenticationController.login(values));
        navigate('/');
      } catch (err) {
        setError(AppError.of(err));
      }
    },
  });
  const username = form.values.username;
  const [accounts, setAccounts] = useState<Persona[]>([]);

  useEffect(() => { authenticationController.personas().then(setAccounts).catch(() => {}); }, []);
  if (user) return <Navigate to="/" replace />;


  const left = (error?.data as { attemptsLeft?: number } | null)?.attemptsLeft;
  return (
    <div className={s.page}>
      <div className={s.column}>
        <Form form={form} className={s.panel}>
          <div className={s.bar}>
            <Icon name="warehouse" size={22} />
            <strong>WISBAR</strong><span className={s.barSub}>Gudang &amp; Produksi</span>
          </div>
          <div className={s.form}>
            <h1>Masuk</h1>
            {error && (
              <Alert tone={error.code === 'Authentication.AccountLocked' ? 'warning' : 'error'} title={MessageManager.text(error.code)}>
                {left !== undefined ? `Sisa ${left} percobaan sebelum akun terkunci selama 15 menit.` : null}
              </Alert>
            )}
            <TextField label="Username" autoFocus autoComplete="username" {...form.field('username')} />
            <TextField label="Password" type="password" autoComplete="current-password" {...form.field('password')} />
            <Btn type="submit" variant="primary" loading={form.isSubmitting}>Masuk</Btn>
          </div>
          <div className={s.foot}>
            <span className="meta">5 kali salah password dalam 15 menit mengunci akun.</span>
          </div>
        </Form>

        <section className={s.panel}>
          <div className={s.head}><h2>Akun demo</h2><span className="meta">Klik untuk mengisi</span></div>
          <DataTable<Persona> rows={accounts} rowKey={a => a.username} label="Akun demo" selected={username}
            onSelect={k => { const a = accounts.find(x => x.username === k); if (a) form.setValues({ username: a.username, password: a.password }); }}
            columns={[
              { key: 'name', header: 'Nama dan jobdesk', width: 230, render: a => <><div>{a.name}</div><div className="meta">{a.jobdesks || '—'}</div></> },
              { key: 'username', header: 'Username', width: 130, code: true },
              { key: 'password', header: 'Password', width: 90, code: true },
            ]} />
        </section>
      </div>
    </div>
  );
}
