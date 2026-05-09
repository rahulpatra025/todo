export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskType = 'today' | 'scheduled' | 'recurring';

export interface Task {
  id: string;
  userId: string;
  title: string;
  description: string;
  priority: TaskPriority;
  category: string;
  type: TaskType;
  dueDate?: string;
  reminderTime?: string;
  recurring: boolean;
  completed: boolean;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  photoURL: string;
  createdAt: string;
}

export interface DailyAnalytic {
  id: string;
  userId: string;
  date: string;
  totalTasks: number;
  completedTasks: number;
  completionPercentage: number;
}
