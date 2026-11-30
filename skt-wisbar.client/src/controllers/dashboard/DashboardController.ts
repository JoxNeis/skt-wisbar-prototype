import { dashboardService, type DashboardData } from '@/services/dashboard/DashboardService';
import { taskService, type Task, type TaskKind, type TaskTarget } from '@/services/dashboard/TaskService';

export type { DashboardData, Task, TaskKind, TaskTarget };

export class DashboardController {
  load(): Promise<DashboardData> {
    return dashboardService.load();
  }

  tasks(): Promise<Task[]> {
    return taskService.mine();
  }
}

export const dashboardController = new DashboardController();
