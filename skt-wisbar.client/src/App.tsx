import { lazy, Suspense, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router';
import { LocaleProvider, ToastProvider } from 'enterract';
import { SessionProvider, useSession } from '@/views/app/SessionProvider';
import { AppShell } from '@/views/app/AppShell';
import { IANA_ZONE } from '@/utils/format';
import { Loading } from '@/views/components/feedback';

// every page is its own chunk, loaded when it is first opened
const LoginPage = lazy(() => import('@/views/pages/auth/LoginPage').then(m => ({ default: m.LoginPage })));
const NotFoundPage = lazy(() => import('@/views/pages/shell/NotFoundPage').then(m => ({ default: m.NotFoundPage })));
const DocumentRedirectPage = lazy(() => import('@/views/pages/shell/DocumentRedirectPage').then(m => ({ default: m.DocumentRedirectPage })));
const DashboardPage = lazy(() => import('@/views/pages/dashboard/DashboardPage').then(m => ({ default: m.DashboardPage })));
const TasksPage = lazy(() => import('@/views/pages/dashboard/TasksPage').then(m => ({ default: m.TasksPage })));
const DeliveryNoteListPage = lazy(() => import('@/views/pages/inbound/DeliveryNoteListPage').then(m => ({ default: m.DeliveryNoteListPage })));
const DeliveryNotePage = lazy(() => import('@/views/pages/inbound/DeliveryNotePage').then(m => ({ default: m.DeliveryNotePage })));
const IncomingListPage = lazy(() => import('@/views/pages/inbound/IncomingListPage').then(m => ({ default: m.IncomingListPage })));
const IncomingStartPage = lazy(() => import('@/views/pages/inbound/IncomingStartPage').then(m => ({ default: m.IncomingStartPage })));
const IncomingPage = lazy(() => import('@/views/pages/inbound/IncomingPage').then(m => ({ default: m.IncomingPage })));
const PlottingListPage = lazy(() => import('@/views/pages/inbound/PlottingListPage').then(m => ({ default: m.PlottingListPage })));
const PlottingPage = lazy(() => import('@/views/pages/inbound/PlottingPage').then(m => ({ default: m.PlottingPage })));
const PutAwayListPage = lazy(() => import('@/views/pages/inbound/PutAwayListPage').then(m => ({ default: m.PutAwayListPage })));
const PutAwayPage = lazy(() => import('@/views/pages/inbound/PutAwayPage').then(m => ({ default: m.PutAwayPage })));
const RequestListPage = lazy(() => import('@/views/pages/request/RequestListPage').then(m => ({ default: m.RequestListPage })));
const RequestFormPage = lazy(() => import('@/views/pages/request/RequestFormPage').then(m => ({ default: m.RequestFormPage })));
const RequestPage = lazy(() => import('@/views/pages/request/RequestPage').then(m => ({ default: m.RequestPage })));
const DaySheetPage = lazy(() => import('@/views/pages/production/DaySheetPage').then(m => ({ default: m.DaySheetPage })));
const StockMovementListPage = lazy(() => import('@/views/pages/movement/StockMovementListPage').then(m => ({ default: m.StockMovementListPage })));
const StockMovementPage = lazy(() => import('@/views/pages/movement/StockMovementPage').then(m => ({ default: m.StockMovementPage })));
const ReclassificationListPage = lazy(() => import('@/views/pages/movement/ReclassificationListPage').then(m => ({ default: m.ReclassificationListPage })));
const ReclassificationNewPage = lazy(() => import('@/views/pages/movement/ReclassificationNewPage').then(m => ({ default: m.ReclassificationNewPage })));
const ReclassificationPage = lazy(() => import('@/views/pages/movement/ReclassificationPage').then(m => ({ default: m.ReclassificationPage })));
const StockReversalListPage = lazy(() => import('@/views/pages/movement/StockReversalListPage').then(m => ({ default: m.StockReversalListPage })));
const StockReversalNewPage = lazy(() => import('@/views/pages/movement/StockReversalNewPage').then(m => ({ default: m.StockReversalNewPage })));
const StockReversalPage = lazy(() => import('@/views/pages/movement/StockReversalPage').then(m => ({ default: m.StockReversalPage })));
const WarehouseMapPage = lazy(() => import('@/views/pages/inventory/WarehouseMapPage').then(m => ({ default: m.WarehouseMapPage })));
const StockPage = lazy(() => import('@/views/pages/inventory/StockPage').then(m => ({ default: m.StockPage })));
const BatchesPage = lazy(() => import('@/views/pages/inventory/BatchesPage').then(m => ({ default: m.BatchesPage })));
const DesignationsPage = lazy(() => import('@/views/pages/inventory/DesignationsPage').then(m => ({ default: m.DesignationsPage })));
const ActivityPage = lazy(() => import('@/views/pages/records/RecordsPages').then(m => ({ default: m.ActivityPage })));
const DocumentsPage = lazy(() => import('@/views/pages/records/RecordsPages').then(m => ({ default: m.DocumentsPage })));
const SignOffsPage = lazy(() => import('@/views/pages/records/RecordsPages').then(m => ({ default: m.SignOffsPage })));
const SystemLogPage = lazy(() => import('@/views/pages/records/RecordsPages').then(m => ({ default: m.SystemLogPage })));
const PermissionsPage = lazy(() => import('@/views/pages/account/PermissionsPage').then(m => ({ default: m.PermissionsPage })));
const SessionsPage = lazy(() => import('@/views/pages/account/SessionsPage').then(m => ({ default: m.SessionsPage })));
const MasterDataPage = lazy(() => import('@/views/pages/master/MasterDataPage').then(m => ({ default: m.MasterDataPage })));

/** Number, date and time formats of the session location (WIB, WITA or WIT). */
function Locale({ children }: { children: ReactNode }) {
  const { user } = useSession();
  return <LocaleProvider locale="id-ID" currency="IDR" timeZone={IANA_ZONE[user?.timeZone ?? 'wib']} weekStartsOn={1}>{children}</LocaleProvider>;
}

export default function App() {
  return (
    <SessionProvider>
      <Locale>
        <ToastProvider position="bottom-right" max={3}>
          <HashRouter>
            <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<AppShell />}>
                <Route index element={<DashboardPage />} />
                <Route path="tasks" element={<TasksPage />} />
                <Route path="documents/:id" element={<DocumentRedirectPage />} />

                <Route path="inbound/delivery-notes" element={<DeliveryNoteListPage />} />
                <Route path="inbound/delivery-notes/:id" element={<DeliveryNotePage />} />
                <Route path="inbound/incomings" element={<IncomingListPage />} />
                <Route path="inbound/incomings/new" element={<IncomingStartPage />} />
                <Route path="inbound/incomings/new/:deliveryNoteId" element={<IncomingStartPage />} />
                <Route path="inbound/incomings/:id" element={<IncomingPage />} />
                <Route path="inbound/plottings" element={<PlottingListPage />} />
                <Route path="inbound/plottings/:type/:id" element={<PlottingPage />} />
                <Route path="inbound/put-aways" element={<PutAwayListPage />} />
                <Route path="inbound/put-aways/:type/:id" element={<PutAwayPage />} />

                <Route path="requests/:type" element={<RequestListPage />} />
                <Route path="requests/:type/new" element={<RequestFormPage />} />
                <Route path="requests/:type/:id" element={<RequestPage />} />
                <Route path="requests/:type/:id/edit" element={<RequestFormPage />} />

                <Route path="production/day-sheet" element={<DaySheetPage />} />

                <Route path="movements/stock-movements" element={<StockMovementListPage />} />
                <Route path="movements/stock-movements/:id" element={<StockMovementPage />} />
                <Route path="movements/reclassifications" element={<ReclassificationListPage />} />
                <Route path="movements/reclassifications/new" element={<ReclassificationNewPage />} />
                <Route path="movements/reclassifications/:id" element={<ReclassificationPage />} />
                <Route path="movements/stock-reversals" element={<StockReversalListPage />} />
                <Route path="movements/stock-reversals/new" element={<StockReversalNewPage />} />
                <Route path="movements/stock-reversals/:id" element={<StockReversalPage />} />

                <Route path="inventory/map" element={<WarehouseMapPage />} />
                <Route path="inventory/stock" element={<StockPage />} />
                <Route path="inventory/batches" element={<BatchesPage />} />
                <Route path="inventory/designations" element={<DesignationsPage />} />

                <Route path="records/documents" element={<DocumentsPage />} />
                <Route path="records/sign-offs" element={<SignOffsPage />} />
                <Route path="records/activity" element={<ActivityPage />} />
                <Route path="records/system-log" element={<SystemLogPage />} />

                <Route path="master/:key" element={<MasterDataPage />} />
                <Route path="accounts/permissions" element={<PermissionsPage />} />
                <Route path="accounts/sessions" element={<SessionsPage />} />

                <Route path="home" element={<Navigate to="/" replace />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
            </Suspense>
          </HashRouter>
        </ToastProvider>
      </Locale>
    </SessionProvider>
  );
}
