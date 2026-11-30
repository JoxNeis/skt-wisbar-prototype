import { useNavigate } from 'react-router';
import { Btn } from '@/views/components/Btn';
import { Tag } from '@/views/components/Tag';
import { Icon, type IconName } from '@/views/components/Icon';
import { targetHref } from '@/views/app/links';
import { fmtAge } from '@/utils/format';
import type { Task, TaskKind } from '@/controllers/dashboard/DashboardController';
import s from './dashboard.module.css';

const ICON: Record<TaskKind, IconName> = {
  sign: 'draw', fix: 'edit_note', receive: 'local_shipping', plot: 'grid_view', put_away: 'move_to_inbox', allocate: 'bookmark',
  pick: 'forklift', handover: 'how_to_reg', day_sheet: 'factory',
};

/** One row per thing waiting for the signed-in person. The button names the next action. */
export function TaskList({ tasks, limit }: { tasks: Task[]; limit?: number }) {
  const navigate = useNavigate();
  const shown = limit ? tasks.slice(0, limit) : tasks;
  return (
    <div>
      {shown.map(task => (
        <div key={task.id} className={s.task}>
          <Icon name={ICON[task.kind]} size={18} className={s.taskIcon} />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className={s.taskTitle}>{task.title}</div>
            <div className={s.taskMeta}>
              <span className="code">{task.documentNumber}</span>
              <span>· menunggu {fmtAge(task.waitingSince)}</span>
              {task.kind === 'fix' && <Tag hue="danger" icon="gpp_bad">Ditolak</Tag>}
            </div>
          </div>
          <Btn size="sm" variant={task.review ? 'primary' : 'secondary'} onClick={() => navigate(targetHref(task.target))}>{task.action}</Btn>
        </div>
      ))}
    </div>
  );
}
