import { useMemo, useState } from 'react';
import { Card, EmptyState, PageHeader, Segmented } from '@/views/components/layout';
import { Loaded } from '@/views/components/feedback';
import { useQuery } from '@/views/components/hooks';
import { dashboardController, type Task } from '@/controllers/dashboard/DashboardController';
import { TaskList } from './TaskList';

type Filter = 'all' | 'work' | 'review';

export function TasksPage() {
  const { data, error } = useQuery(() => dashboardController.tasks());
  const [filter, setFilter] = useState<Filter>('all');
  const shown = useMemo(() => (data ?? []).filter((x: Task) => filter === 'all' || (filter === 'review' ? x.review : !x.review)), [data, filter]);
  return (
    <>
      <PageHeader title="Tugas saya" subtitle="Semua yang menunggu Anda, paling lama di atas. Tombolnya langsung membuka langkah berikutnya." />
      <Loaded data={data} error={error}>{tasks => (
        <>
          <div style={{ marginBottom: 12 }}>
            <Segmented<Filter> value={filter} onChange={setFilter} options={[
              { key: 'all', label: 'Semua', count: tasks.length },
              { key: 'work', label: 'Pekerjaan', count: tasks.filter(x => !x.review).length },
              { key: 'review', label: 'Tanda tangan', count: tasks.filter(x => x.review).length },
            ]} />
          </div>
          <Card flush>
            {shown.length ? <TaskList tasks={shown} /> : <EmptyState icon="done_all" title="Tidak ada tugas">Ganti persona di bilah atas untuk melihat tugas peran lain.</EmptyState>}
          </Card>
        </>
      )}</Loaded>
    </>
  );
}
