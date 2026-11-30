import { Suspense, useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { AutoComplete, Badge, IconButton, MenuButton, Select, useToast } from 'enterract';
import { Icon } from '@/views/components/Icon';
import { Loading } from '@/views/components/feedback';
import { ErrorBoundary } from '@/views/components/ErrorBoundary';
import { useSession } from './SessionProvider';
import { NAV, findNavItem, type NavItem, type NavSection } from './nav';
import { documentHref, href } from './links';
import { authenticationController, type Persona } from '@/controllers/authentication/AuthenticationController';
import { dashboardController } from '@/controllers/dashboard/DashboardController';
import { recordsController } from '@/controllers/records/RecordsController';
import { deliveryNoteController } from '@/controllers/inbound/DeliveryNoteController';
import { inventoryController } from '@/controllers/inventory/InventoryController';
import { MessageManager } from '@/managers/MessageManager';
import { AppError } from '@/managers/AppError';
import { cx } from '@/utils/format';
import s from './shell.module.css';

function useNarrow() {
  const [narrow, setNarrow] = useState(() => window.innerWidth < 1280);
  useEffect(() => {
    const h = () => setNarrow(window.innerWidth < 1280);
    window.addEventListener('resize', h);
    return () => window.removeEventListener('resize', h);
  }, []);
  return narrow;
}

/** `collapsed`: icon rail. `overlay`: the full menu opened over the page from the rail (narrow screens, tablets). */
function Sidebar({ collapsed, overlay, onExpand, onNavigate }: { collapsed: boolean; overlay: boolean; onExpand: () => void; onNavigate: () => void }) {
  const { can } = useSession();
  const { pathname } = useLocation();
  const current = findNavItem(pathname)?.section.key;
  const [toggled, setOpen] = useState<Record<string, boolean>>({});
  const isOpenKey = (k: string) => toggled[k] ?? k === current;
  const visible = (x: { perm?: NavItem['perm'] }) => !x.perm || can(x.perm);
  const sections = NAV.filter(visible).map(sec => ({ ...sec, items: sec.items?.filter(visible) })).filter(sec => sec.to || sec.items?.length);

  const group = (sec: NavSection) => {
    if (sec.to) {
      return (
        <NavLink key={sec.key} to={sec.to} end className={({ isActive }) => cx(s.navLink, isActive && s.navActive)} title={collapsed ? sec.label : undefined} onClick={onNavigate}>
          <Icon name={sec.icon} size={18} /><span className={s.navLabel}>{sec.label}</span>
        </NavLink>
      );
    }
    const isOpen = isOpenKey(sec.key);
    return (
      <div key={sec.key} className={cx(isOpen && s.groupOpen)}>
        <button type="button" className={cx(s.groupBtn, collapsed && current === sec.key && s.navActive)} aria-expanded={isOpen} title={collapsed ? sec.label : undefined}
          onClick={() => { if (collapsed) { setOpen(o => ({ ...o, [sec.key]: true })); onExpand(); } else setOpen(o => ({ ...o, [sec.key]: !isOpenKey(sec.key) })); }}>
          <Icon name={sec.icon} size={18} /><span className={s.navLabel}>{sec.label}</span><Icon name="keyboard_arrow_down" size={18} className={s.chev} />
        </button>
        {isOpen && (
          <div className={s.sub}>
            {sec.items!.map(it => (
              <NavLink key={it.to} to={it.to} className={({ isActive }) => cx(s.subLink, isActive && s.subActive)} onClick={onNavigate}>{it.label}</NavLink>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside className={cx(s.sidebar, collapsed && s.rail, overlay && s.sidebarOverlay)}>
      <nav className={s.nav} aria-label="Menu utama">{sections.map(group)}</nav>
    </aside>
  );
}

interface Hit { code: string; text: string; to: string }

/** What the global search offers: document numbers, delivery numbers, bins and batches. */
async function searchIndex(canRecords: boolean): Promise<Hit[]> {
  const [docs, notes, stock] = await Promise.all([
    canRecords ? recordsController.documents() : Promise.resolve([]), deliveryNoteController.list(), inventoryController.stock(),
  ]);
  const out: Hit[] = [];
  for (const d of docs) if (!d.deleted) out.push({ code: d.documentNumber, text: d.typeLabel, to: documentHref(d.type, d.id) });
  for (const n of notes) {
    out.push({ code: n.deliveryNumber, text: `Surat jalan · ${n.fromName}`, to: href.deliveryNote(n.id) });
    if (!canRecords) out.push({ code: n.documentNumber, text: 'Surat jalan', to: href.deliveryNote(n.id) });
  }
  const seen = new Set<string>();
  for (const r of stock) {
    const bin = `bin:${r.warehouseId}:${r.binCode}`;
    if (!seen.has(bin)) { seen.add(bin); out.push({ code: r.binCode, text: `Bin · ${r.warehouseCode}`, to: href.map(r.warehouseId, r.binCode) }); }
    if (!seen.has(`batch:${r.batchCode}`)) { seen.add(`batch:${r.batchCode}`); out.push({ code: r.batchCode, text: `Batch · ${r.itemCode} ${r.itemName}`, to: href.stock(r.batchCode) }); }
  }
  return out;
}

function TopBar({ narrow, navOpen, onMenu }: { narrow: boolean; navOpen: boolean; onMenu: () => void }) {
  const { user, can, epoch, loginAs, switchLocation, resetDemo, logout } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const { pathname } = useLocation();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [taskCount, setTaskCount] = useState(0);
  const [personas, setPersonas] = useState<Persona[]>([]);

  useEffect(() => { dashboardController.tasks().then(ts => setTaskCount(ts.length)).catch(() => setTaskCount(0)); }, [epoch, pathname]);
  useEffect(() => { authenticationController.personas().then(setPersonas).catch(() => {}); }, [epoch]);

  const fail = (e: unknown) => { const err = AppError.of(e); toast.show({ tone: 'error', title: MessageManager.text(err.code), message: err.code }); };

  /** A scanner types the code and presses Enter: open the document, bin or batch it names. */
  const go = async (raw: string) => {
    const code = raw.trim().toLowerCase();
    if (!code) return;
    const list = hits.length ? hits : await searchIndex(can('records.view'));
    const hit = list.find(h => h.code.toLowerCase() === code);
    setQ('');
    (document.activeElement as HTMLElement | null)?.blur();
    if (hit) navigate(hit.to);
    else toast.show({ tone: 'warning', title: `Tidak ditemukan: “${raw.trim()}”`, message: 'Coba nomor dokumen, nomor surat jalan, kode bin atau kode batch.' });
  };

  return (
    <header className={s.topbar}>
      {narrow
        ? <button type="button" className={s.brand} onClick={onMenu} aria-label="Menu" aria-expanded={navOpen}><Icon name={navOpen ? 'close' : 'menu'} size={24} /></button>
        : <Link to="/" className={s.brand}>
            <Icon name="warehouse" size={22} />
            <span className={s.brandText}><strong>WISBAR</strong><span className={s.brandSub}>Gudang &amp; Produksi</span></span>
          </Link>}
      <div className={s.site} title="Lokasi sesi: dokumen baru dibuat di lokasi ini">
        <Icon name="location_on" size={18} />
        {user && user.locations.length > 1
          ? <Select<number> label="Lokasi" hideLabel className={s.shellSelect} value={user.locationId} options={user.locations.map(l => ({ key: l.id, label: l.label }))}
              onChange={v => { if (v) switchLocation(v).catch(fail); }} />
          : <span>{user?.locationName}</span>}
      </div>
      <div className={s.search}>
        <Icon name="search" size={18} />
        <AutoComplete label="Cari atau scan" hideLabel value={q} onChange={v => setQ(v ?? '')} placeholder="Cari atau scan dokumen, bin atau batch"
          minChars={1} debounce={80} emptyText="Tidak ada yang cocok" className={s.searchField}
          onFocus={() => { searchIndex(can('records.view')).then(setHits).catch(() => {}); }}
          loadSuggestions={async text => {
            const t = text.trim().toLowerCase();
            const list = hits.length ? hits : await searchIndex(can('records.view'));
            return list.filter(h => h.code.toLowerCase().includes(t) || h.text.toLowerCase().includes(t)).slice(0, 12)
              .map(h => ({ key: h.to, label: h.code, description: h.text }));
          }}
          onSuggestionSelect={o => { setQ(''); (document.activeElement as HTMLElement | null)?.blur(); navigate(String(o.key)); }}
          onKeyDown={e => {
            // Enter without a highlighted suggestion: the scanner typed an exact code
            if (e.key === 'Enter' && !e.currentTarget.getAttribute('aria-activedescendant')) go(q);
          }} />
        <Icon name="qr_code_scanner" size={18} />
      </div>
      <div className="grow" />
      <div className={s.persona} title="Hanya di prototipe: lihat layar, menu dan tugas tiap peran">
        <span className={s.personaLabel}>Lihat sebagai</span>
        <Select<number> label="Lihat sebagai" hideLabel className={s.shellSelect} value={user?.userId ?? null}
          options={personas.map(p => ({ key: p.userId, label: p.name, description: p.jobdesks }))}
          renderValue={o => <>{o.label} · {personas.find(p => p.userId === o.key)?.jobdesks}</>}
          onChange={v => { if (v) loginAs(v).then(() => navigate('/')).catch(fail); }} />
      </div>
      <span className={s.bell}>
        <IconButton variant="ghost" className={s.iconBtn} icon={<Icon name="notifications" />} aria-label={`Tugas saya: ${taskCount} menunggu`} onClick={() => navigate('/tasks')} />
        <Badge tone="danger" count={taskCount} className={s.count} aria-hidden />
      </span>
      <MenuButton variant="ghost" className={s.userBtn} aria-label="Menu pengguna" placement="bottom-end"
        items={[
          { key: 'who', label: user ? `${user.jobdesks.join(', ') || (user.role === 'normal' ? 'Tanpa jobdesk' : 'Admin')} · ${user.locationCode}${user.supervisorName ? ` · atasan ${user.supervisorName}` : ''}` : '', disabled: true },
          { key: 'reset', label: 'Reset data demo', icon: <Icon name="restart_alt" size={18} />, separatorBefore: true,
            onSelect: () => { resetDemo().then(() => { navigate('/'); toast.show({ tone: 'info', title: 'Data demo dikembalikan ke awal' }); }).catch(fail); } },
          { key: 'logout', label: 'Keluar', icon: <Icon name="logout" size={18} />, onSelect: () => { logout().then(() => navigate('/login')); } },
        ]}>
        <span className={s.avatar}>{user?.initials ?? '··'}</span>
        <span className={s.userName}>{user?.name ?? '…'}</span>
      </MenuButton>
    </header>
  );
}

export function AppShell() {
  const narrow = useNarrow();
  const { ready, user, epoch } = useSession();
  const { pathname } = useLocation();
  const [navOpen, setNavOpen] = useState(false);
  if (!ready) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  const overlay = narrow && navOpen;
  return (
    <div className={cx(s.shell, narrow && s.collapsed)}>
      <TopBar narrow={narrow} navOpen={overlay} onMenu={() => setNavOpen(o => !o)} />
      <Sidebar collapsed={narrow && !navOpen} overlay={overlay} onExpand={() => setNavOpen(true)} onNavigate={() => setNavOpen(false)} />
      {overlay && <div className={s.navScrim} onClick={() => setNavOpen(false)} />}
      <main className={s.content} key={`${epoch}`}>
        <ErrorBoundary resetKey={pathname}><Suspense fallback={<Loading />}><Outlet key={pathname} /></Suspense></ErrorBoundary>
      </main>
    </div>
  );
}
