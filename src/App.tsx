/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { 
  onAuthStateChanged, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut,
  User
} from 'firebase/auth';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  doc, 
  deleteDoc,
  setDoc,
  getDoc,
  serverTimestamp,
  orderBy,
  Timestamp
} from 'firebase/firestore';
import { auth, db } from './lib/firebase';
import { Task, UserProfile, TaskType } from './types';
import { 
  Layout, 
  CheckCircle2, 
  Circle, 
  Calendar, 
  Clock, 
  Plus, 
  Search, 
  Bell, 
  Settings, 
  BarChart3, 
  Home, 
  Repeat, 
  Trash2,
  ChevronRight,
  TrendingUp,
  Award,
  Flame,
  MoreVertical,
  LogOut,
  User as UserIcon,
  Filter
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  BarChart, 
  Bar,
  Cell,
  PieChart,
  Pie
} from 'recharts';
import { format, isToday, isFuture, startOfWeek, endOfWeek, eachDayOfInterval, isSameDay } from 'date-fns';
import { cn } from './lib/utils';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}


// --- Components ---

function Button({ 
  children, 
  className, 
  variant = 'primary', 
  size = 'md',
  ...props 
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { 
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}) {
  const variants = {
    primary: 'bg-sky-500 text-white hover:bg-sky-600 shadow-sm shadow-sky-200',
    secondary: 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200',
    ghost: 'hover:bg-slate-100 text-slate-600 border border-slate-200 bg-white',
    danger: 'bg-red-50 text-red-600 hover:bg-red-100 border border-red-100',
    success: 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100 border border-emerald-100',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-[10px] uppercase font-bold tracking-wider',
    md: 'px-4 py-2 text-sm',
    lg: 'px-6 py-3 text-base',
    icon: 'p-2 rounded-lg',
  };

  return (
    <button 
      className={cn(
        'rounded-lg font-semibold transition-all active:scale-95 disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

function Card({ children, className, hover = true }: { children: React.ReactNode; className?: string; hover?: boolean }) {
  return (
    <div className={cn(
      'bg-white border border-slate-200 rounded-xl p-5 shadow-sm transition-all',
      hover && 'hover:shadow-md hover:border-sky-200 hover:scale-[1.005]',
      className
    )}>
      {children}
    </div>
  );
}

// --- Main App ---

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [view, setView] = useState<'today' | 'scheduled' | 'recurring' | 'analytics' | 'settings'>('today');
  const [isAddTaskOpen, setIsAddTaskOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth > 1024);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, 'tasks'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const taskList = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Task[];
      setTasks(taskList);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'tasks');
    });

    return () => unsubscribe();
  }, [user]);

  // Logic to reset recurring tasks daily
  useEffect(() => {
    if (!user || tasks.length === 0) return;

    const resetRecurringTasks = async () => {
      const today = format(new Date(), 'yyyy-MM-dd');
      const recurringToReset = tasks.filter(t => 
        t.type === 'recurring' && 
        t.completed && 
        t.completedAt && 
        format(new Date(t.completedAt), 'yyyy-MM-dd') !== today
      );

      for (const task of recurringToReset) {
        try {
          await updateDoc(doc(db, 'tasks', task.id), {
            completed: false,
            updatedAt: new Date().toISOString()
          });
        } catch (e) {
          handleFirestoreError(e, OperationType.UPDATE, `tasks/${task.id}`);
        }
      }
    };

    resetRecurringTasks();
  }, [user, tasks.length]); // Check whenever the list of tasks changes or user logs in

  const handleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      
      // Create user document if it doesn't exist
      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);
      
      if (!userSnap.exists()) {
        await setDoc(userRef, {
          name: user.displayName,
          email: user.email,
          photoURL: user.photoURL,
          createdAt: new Date().toISOString()
        });
      }
    } catch (error) {
      console.error('Login failed', error);
    }
  };

  const handleLogout = () => signOut(auth);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <motion.div 
          animate={{ scale: [1, 1.1, 1] }} 
          transition={{ repeat: Infinity, duration: 2 }}
          className="w-16 h-16 bg-sky-500 rounded-3xl flex items-center justify-center shadow-lg shadow-sky-100"
        >
          <div className="w-8 h-8 border-4 border-white border-t-transparent rounded-full animate-spin" />
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-sky-400 via-blue-500 to-sky-600 flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white/90 backdrop-blur-xl p-8 rounded-[2rem] shadow-2xl max-w-md w-full text-center space-y-6"
        >
          <div className="w-20 h-20 bg-sky-500 text-white rounded-3xl flex items-center justify-center mx-auto shadow-xl shadow-sky-100">
            <CheckCircle2 size={40} />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2 tracking-tight">TaskFlow Pro</h1>
            <p className="text-gray-600">Premium productivity, simplified for you.</p>
          </div>
          <Button onClick={handleLogin} className="w-full py-4 rounded-2xl" size="lg">
            <UserIcon size={20} />
            Sign in with Google
          </Button>
          <p className="text-xs text-gray-400">By signing in, you agree to our Terms of Service</p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row overflow-hidden">
      {/* Sidebar - Desktop */}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 bg-sky-600 flex flex-col text-slate-200 transform transition-transform duration-300 md:relative md:translate-x-0 shadow-2xl md:shadow-none",
        !isSidebarOpen && "-translate-x-full md:hidden"
      )}>
        <div className="h-full flex flex-col p-6">
          <div className="flex items-center gap-3 mb-10">
            <div className="w-8 h-8 bg-white/20 text-white rounded-lg flex items-center justify-center font-bold shadow-lg shadow-sky-700/50">
              T
            </div>
            <span className="text-xl font-bold tracking-tight text-white">TodoFlow</span>
          </div>

          <nav className="flex-1 space-y-1">
            <SidebarItem 
              icon={<Home size={18} />} 
              label="Today's Focus" 
              active={view === 'today'} 
              onClick={() => { setView('today'); if(window.innerWidth < 768) setIsSidebarOpen(false); }} 
              count={tasks.filter(t => isToday(new Date(t.dueDate || t.createdAt)) && !t.completed).length}
            />
            <SidebarItem 
              icon={<Calendar size={18} />} 
              label="Scheduled" 
              active={view === 'scheduled'} 
              onClick={() => { setView('scheduled'); if(window.innerWidth < 768) setIsSidebarOpen(false); }} 
              count={tasks.filter(t => t.type === 'scheduled' && !t.completed).length}
            />
            <SidebarItem 
              icon={<Repeat size={18} />} 
              label="Recurring" 
              active={view === 'recurring'} 
              onClick={() => { setView('recurring'); if(window.innerWidth < 768) setIsSidebarOpen(false); }} 
              count={tasks.filter(t => t.type === 'recurring').length}
            />
            <SidebarItem 
              icon={<BarChart3 size={18} />} 
              label="Analytics" 
              active={view === 'analytics'} 
              onClick={() => { setView('analytics'); if(window.innerWidth < 768) setIsSidebarOpen(false); }} 
            />
          </nav>

          <div className="mt-auto pt-6 space-y-4">
            <div className="bg-sky-700/40 rounded-xl p-4">
              <div className="text-[10px] font-bold uppercase tracking-wider text-sky-200">Weekly Goal</div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-bold text-white">84%</span>
                <span className="text-xs text-sky-300 transition-opacity opacity-80">+12%</span>
              </div>
              <div className="w-full bg-sky-800 rounded-full h-1.5 mt-2">
                <div className="bg-white h-1.5 rounded-full shadow-[0_0_8px_rgba(255,255,255,0.6)]" style={{ width: '84%' }}></div>
              </div>
            </div>

            <div className="space-y-1">
              <SidebarItem 
                icon={<Settings size={18} />} 
                label="Settings" 
                active={view === 'settings'} 
                onClick={() => { setView('settings'); if(window.innerWidth < 768) setIsSidebarOpen(false); }} 
              />
              <button 
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 py-2 text-sky-100 hover:bg-white/10 rounded-lg transition-colors text-sm font-medium"
              >
                <LogOut size={18} />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative">
        {/* Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 sm:px-8 flex items-center justify-between sticky top-0 z-40">
          <div className="flex items-center gap-4 flex-1">
             <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
            >
              <Layout size={20} />
            </button>
            <div className="max-w-md w-full relative hidden sm:block">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input 
                type="text" 
                placeholder="Search tasks or analytics..." 
                className="w-full pl-10 pr-4 py-2 bg-slate-100 border-none rounded-full focus:ring-2 focus:ring-sky-500 focus:bg-white transition-all text-sm placeholder:text-slate-400"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center gap-4 sm:gap-6">
            <button className="relative text-slate-400 hover:text-sky-600 transition-colors hidden xs:block">
              <Bell size={20} />
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white" />
            </button>
            <div className="flex items-center gap-3 ml-2">
              <div className="text-right hidden sm:block">
                <p className="text-sm font-bold text-slate-900 leading-none">{user.displayName}</p>
                <p className="text-[10px] text-slate-500 mt-1 uppercase font-bold tracking-wider">Pro Account</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-sky-100 border-2 border-sky-200 flex items-center justify-center overflow-hidden">
                <img 
                  src={user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.displayName}`} 
                  alt="Profile" 
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </header>

        {/* Scrollable View Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-8">
           {view === 'today' && <TodayView tasks={tasks} searchQuery={searchQuery} />}
           {view === 'scheduled' && <ScheduledView tasks={tasks} searchQuery={searchQuery} />}
           {view === 'recurring' && <RecurringView tasks={tasks} searchQuery={searchQuery} />}
           {view === 'analytics' && <AnalyticsView tasks={tasks} />}
           {view === 'settings' && <SettingsView user={user} />}
        </div>

        {/* FAB for mobile/desktop */}
        {view !== 'analytics' && view !== 'settings' && (
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setIsAddTaskOpen(true)}
            className="fixed bottom-8 right-8 w-14 h-14 bg-sky-500 text-white rounded-2xl shadow-xl shadow-sky-200 flex items-center justify-center z-50 cursor-pointer"
          >
            <Plus size={28} />
          </motion.button>
        )}

        <AnimatePresence>
          {isAddTaskOpen && (
            <AddTaskModal onClose={() => setIsAddTaskOpen(false)} userId={user.uid} />
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

// --- View Components ---

function SidebarItem({ icon, label, active, onClick, count }: { 
  icon: React.ReactNode; 
  label: string; 
  active?: boolean; 
  onClick: () => void;
  count?: number;
}) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "w-full flex items-center justify-between px-3 py-2 rounded-lg transition-all duration-200 group text-sm font-medium",
        active 
          ? "bg-white/20 text-white shadow-sm" 
          : "text-sky-100 hover:bg-white/10 hover:text-white"
      )}
    >
      <div className="flex items-center gap-3">
        <span className={cn(active ? "text-sky-200" : "text-sky-300 transition-colors group-hover:text-sky-100")}>{icon}</span>
        <span>{label}</span>
      </div>
      {count !== undefined && count > 0 && (
        <span className={cn(
          "text-[10px] font-bold px-2 py-0.5 rounded",
          active ? "bg-sky-400/30 text-white" : "bg-sky-800/60 text-sky-300"
        )}>
          {count}
        </span>
      )}
    </button>
  );
}

function TodayView({ tasks, searchQuery }: { tasks: Task[], searchQuery: string }) {
  const todayTasks = tasks.filter(t => {
    const isTodayTask = isToday(new Date(t.dueDate || t.createdAt)) || t.type === 'recurring';
    const matchesSearch = t.title.toLowerCase().includes(searchQuery.toLowerCase());
    return isTodayTask && matchesSearch;
  });

  // Split into undone and completed
  const activeTasks = todayTasks.filter(t => !t.completed).sort((a, b) => {
    // Scheduled tasks for TODAY first
    const aScheduled = isToday(new Date(a.dueDate || '')) ? 1 : 0;
    const bScheduled = isToday(new Date(b.dueDate || '')) ? 1 : 0;
    if (aScheduled !== bScheduled) return bScheduled - aScheduled;
    return 0; // Maintain Firebase order or priority
  });
  
  const completedTasks = todayTasks.filter(t => t.completed);

  return (
    <div className="max-w-6xl mx-auto grid grid-cols-12 gap-8 pb-20">
      <div className="col-span-12 lg:col-span-8 space-y-8">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">Today's Focus</h1>
            <p className="text-sm font-semibold text-slate-500 uppercase tracking-widest">{format(new Date(), 'EEEE, MMMM do')}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm"><Filter size={14} /> Filter</Button>
          </div>
        </div>

        <section className="space-y-6">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.6)]"></span>
            <span className="text-[10px] font-black uppercase tracking-widest text-blue-600">Active Pipeline</span>
          </div>
          
          {activeTasks.length === 0 ? (
            <EmptyState title="All caught up!" description="You've completed everything for today. Time for a break?" />
          ) : (
            <div className="space-y-3">
              {activeTasks.map(task => (
                <TaskItem key={task.id} task={task} />
              ))}
            </div>
          )}
        </section>

        {completedTasks.length > 0 && (
          <section className="space-y-6">
            <div className="flex items-center gap-4 py-4">
               <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Completed</span>
               <div className="h-[1px] flex-1 bg-slate-200"></div>
            </div>
            <div className="space-y-3">
              {completedTasks.map(task => (
                <TaskItem key={task.id} task={task} />
              ))}
            </div>
          </section>
        )}
      </div>

      <div className="col-span-12 lg:col-span-4 space-y-6">
        <Card className="p-6">
          <h3 className="font-bold text-slate-900 mb-4 tracking-tight">Today's Productivity</h3>
          <div className="flex justify-center relative py-4">
            <svg className="w-40 h-40 transform -rotate-90">
              <circle cx="80" cy="80" r="70" stroke="currentColor" strokeWidth="12" fill="transparent" className="text-slate-100" />
              <motion.circle 
                cx="80" cy="80" r="70" stroke="currentColor" strokeWidth="12" fill="transparent" 
                strokeDasharray={440} 
                initial={{ strokeDashoffset: 440 }}
                animate={{ strokeDashoffset: 440 - (440 * (completedTasks.length / (todayTasks.length || 1))) }}
                transition={{ duration: 1.5, ease: "easeOut" }}
                className="text-sky-500 drop-shadow-[0_0_8px_rgba(14,165,233,0.4)]" 
                strokeLinecap="round"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-3xl font-black text-slate-900">
                {Math.round((completedTasks.length / (todayTasks.length || 1)) * 100)}%
              </span>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Progress</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 mt-6 border-t border-slate-50 pt-4">
            <div className="text-center border-r border-slate-100">
              <div className="text-lg font-black text-slate-800">{completedTasks.length}</div>
              <div className="text-[10px] uppercase font-black text-slate-400">Done</div>
            </div>
            <div className="text-center">
              <div className="text-lg font-black text-slate-800">{activeTasks.length}</div>
              <div className="text-[10px] uppercase font-black text-slate-400">To-Go</div>
            </div>
          </div>
        </Card>

        <div className="bg-gradient-to-br from-sky-500 to-blue-600 rounded-2xl p-6 text-white shadow-xl shadow-sky-100 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest opacity-80">Daily Streak</div>
            <div className="text-3xl font-black mt-1">7 Days</div>
          </div>
          <div className="w-14 h-14 bg-white/20 rounded-full flex items-center justify-center text-3xl">
            🔥
          </div>
        </div>
      </div>
    </div>
  );
}

function ScheduledView({ tasks, searchQuery }: { tasks: Task[], searchQuery: string }) {
  const scheduledTasks = tasks.filter(t => 
    t.type === 'scheduled' && 
    isFuture(new Date(t.dueDate || '')) &&
    t.title.toLowerCase().includes(searchQuery.toLowerCase())
  ).sort((a, b) => new Date(a.dueDate || '').getTime() - new Date(b.dueDate || '').getTime());

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="space-y-1">
        <h2 className="text-3xl font-bold text-slate-900">Scheduled</h2>
        <p className="text-slate-500 font-medium">Future commitments and deadlines</p>
      </div>

      {scheduledTasks.length === 0 ? (
        <EmptyState title="No future tasks" description="Plan ahead by scheduling tasks for specific dates." />
      ) : (
        <div className="space-y-8">
           {/* Simple grouping by date could be added here */}
           <div className="space-y-3">
            {scheduledTasks.map(task => (
              <TaskItem key={task.id} task={task} />
            ))}
           </div>
        </div>
      )}
    </div>
  );
}

function RecurringView({ tasks, searchQuery }: { tasks: Task[], searchQuery: string }) {
  const recurringTasks = tasks.filter(t => 
    t.type === 'recurring' && 
    t.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="space-y-1">
        <h2 className="text-3xl font-bold text-slate-900">Recurring</h2>
        <p className="text-slate-500 font-medium">Habits that repeat every day</p>
      </div>

      {recurringTasks.length === 0 ? (
        <EmptyState title="No habits yet" description="Create tasks that automatically reset every morning." />
      ) : (
        <div className="space-y-3">
          {recurringTasks.map(task => (
            <TaskItem key={task.id} task={task} />
          ))}
        </div>
      )}
    </div>
  );
}

function AnalyticsView({ tasks }: { tasks: Task[] }) {
  const last7Days = eachDayOfInterval({
    start: startOfWeek(new Date()),
    end: endOfWeek(new Date())
  });

  const dailyStats = last7Days.map(day => {
    const tasksOnDay = tasks.filter(t => 
      isSameDay(new Date(t.completedAt || t.createdAt), day)
    );
    const completed = tasksOnDay.filter(t => t.completed).length;
    return {
      name: format(day, 'EEE'),
      total: tasksOnDay.length,
      completed,
      rate: tasksOnDay.length > 0 ? (completed / tasksOnDay.length) * 100 : 0
    };
  });

  const categoryData = [
    { name: 'Work', value: tasks.filter(t => t.category === 'Work').length },
    { name: 'Personal', value: tasks.filter(t => t.category === 'Personal').length },
    { name: 'Health', value: tasks.filter(t => t.category === 'Health').length },
    { name: 'Finance', value: tasks.filter(t => t.category === 'Finance').length },
  ].filter(c => c.value > 0);

  const totalCompleted = tasks.filter(t => t.completed).length;
  const completionRate = tasks.length > 0 ? Math.round((totalCompleted / tasks.length) * 100) : 0;

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-10">
      <div className="space-y-1">
        <h2 className="text-3xl font-bold text-slate-900">Analytics</h2>
        <p className="text-slate-500 font-medium">Your productivity trends over time</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h3 className="font-bold text-slate-800">Weekly Performance</h3>
              <p className="text-xs text-slate-500">Completed vs Total tasks</p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-sky-500"/> Total</div>
              <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-emerald-400"/> Done</div>
            </div>
          </div>
          <div className="h-64 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyStats}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="name" fontSize={12} axisLine={false} tickLine={false} />
                <YAxis fontSize={12} axisLine={false} tickLine={false} />
                <Tooltip 
                  cursor={{ fill: '#F1F5F9' }}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                />
                <Bar dataKey="total" fill="#6366F1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completed" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="flex flex-col items-center justify-center space-y-4">
          <h3 className="font-bold text-slate-800 text-center">Completion Rate</h3>
          <div className="relative w-40 h-40 flex items-center justify-center">
             <svg className="w-full h-full transform -rotate-90">
               <circle cx="80" cy="80" r="70" fill="transparent" stroke="#F1F5F9" strokeWidth="12" />
               <motion.circle 
                cx="80" cy="80" r="70" fill="transparent" stroke="#6366F1" strokeWidth="12" 
                strokeDasharray={440} 
                initial={{ strokeDashoffset: 440 }}
                animate={{ strokeDashoffset: 440 - (440 * completionRate) / 100 }}
                transition={{ duration: 1.5, ease: "easeOut" }}
                strokeLinecap="round"
               />
             </svg>
             <div className="absolute inset-0 flex flex-col items-center justify-center">
               <span className="text-4xl font-black text-slate-900">{completionRate}%</span>
               <span className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Progress</span>
             </div>
          </div>
          <p className="text-sm text-slate-500 text-center px-4">
            You processed {tasks.length} tasks this week. Keep up the momentum!
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <h3 className="font-bold text-slate-800 mb-6 font-sans">Productivity Trend</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dailyStats}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="name" fontSize={12} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '12px' }} />
                <Line type="monotone" dataKey="rate" stroke="#0EA5E9" strokeWidth={3} dot={{ fill: '#0EA5E9', r: 4 }} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        
        <Card>
           <h3 className="font-bold text-slate-800 mb-6">Distribution</h3>
           <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryData}
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {categoryData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={['#0EA5E9', '#10B981', '#F59E0B', '#EF4444'][index % 4]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
           </div>
           <div className="grid grid-cols-2 gap-4 mt-2">
             {categoryData.map((cat, i) => (
               <div key={cat.name} className="flex items-center gap-2 text-xs">
                 <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: ['#0EA5E9', '#10B981', '#F59E0B', '#EF4444'][i % 4] }} />
                 <span className="text-slate-600 truncate">{cat.name} ({cat.value})</span>
               </div>
             ))}
           </div>
        </Card>
      </div>
    </div>
  );
}

function SettingsView({ user }: { user: User }) {
  return (
    <div className="max-w-2xl mx-auto space-y-8">
       <div className="space-y-1">
        <h2 className="text-3xl font-bold text-slate-900">Settings</h2>
        <p className="text-slate-500 font-medium">Manage your account and preferences</p>
      </div>

      <Card className="space-y-6">
        <div className="flex items-center gap-4">
          <img src={user.photoURL || ''} className="w-16 h-16 rounded-2xl" />
          <div>
            <h3 className="font-bold text-lg">{user.displayName}</h3>
            <p className="text-sm text-slate-500">{user.email}</p>
          </div>
          <Button variant="secondary" className="ml-auto" size="sm">Edit Profile</Button>
        </div>

        <div className="space-y-4 pt-4 border-t border-slate-100">
           <ToggleItem label="Dark Mode" description="Switch between light and dark themes" />
           <ToggleItem label="Email Notifications" description="Receive daily productivity digests" />
           <ToggleItem label="Smart Sorting" description="Automatically prioritize scheduled tasks" defaultOn />
        </div>
      </Card>

      <Card className="border-red-100 bg-red-50/30">
        <h3 className="font-bold text-red-600 mb-2">Danger Zone</h3>
        <p className="text-sm text-red-500 mb-4">Deleting your account will permanently remove all your tasks and analytics.</p>
        <Button variant="danger" size="sm">Delete Account</Button>
      </Card>
    </div>
  );
}

// --- List Items ---

function TaskItem({ task }: { task: Task }) {
  const [deleting, setDeleting] = useState(false);

  const toggleComplete = async () => {
    try {
      await updateDoc(doc(db, 'tasks', task.id), {
        completed: !task.completed,
        completedAt: !task.completed ? new Date().toISOString() : null,
        updatedAt: new Date().toISOString()
      });
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `tasks/${task.id}`);
    }
  };

  const deleteTask = async () => {
    if (confirm('Are you sure you want to delete this task?')) {
      setDeleting(true);
      try {
        await deleteDoc(doc(db, 'tasks', task.id));
      } catch (e) {
        handleFirestoreError(e, OperationType.DELETE, `tasks/${task.id}`);
        setDeleting(false);
      }
    }
  };

  const isTodayScheduled = isToday(new Date(task.dueDate || '')) && task.type === 'scheduled';
  
  const priorityColors = {
    high: 'border-l-red-500',
    medium: 'border-l-sky-500',
    low: 'border-l-emerald-500',
  };

  return (
    <motion.div 
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className={cn(
        "group bg-white border border-slate-100 border-l-4 rounded-xl p-4 flex items-center gap-4 transition-all hover:scale-[1.01] hover:shadow-sm shadow-slate-100",
        priorityColors[task.priority] || 'border-l-slate-300',
        task.completed && "opacity-75 grayscale-[0.2]"
      )}
    >
      <button 
        onClick={toggleComplete}
        className={cn(
          "w-6 h-6 rounded border-2 transition-all flex items-center justify-center shrink-0 cursor-pointer shadow-sm",
          task.completed 
            ? "bg-emerald-500 border-emerald-500 text-white" 
            : "border-slate-200 group-hover:border-sky-400 bg-white"
        )}
      >
        <AnimatePresence>
          {task.completed && (
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}>
              <CheckCircle2 size={14} strokeWidth={3} />
            </motion.div>
          )}
        </AnimatePresence>
      </button>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <h4 className={cn(
            "font-bold text-slate-800 text-sm tracking-tight truncate",
            task.completed && "text-slate-400 line-through decoration-emerald-500/30"
          )}>
            {task.title}
          </h4>
          {isTodayScheduled && !task.completed && (
             <span className="bg-blue-100 text-blue-700 text-[9px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-widest shadow-sm">Upcoming</span>
          )}
          {task.type === 'recurring' && (
            <div className="bg-purple-50 text-purple-600 text-[9px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-widest flex items-center gap-1 shadow-sm">
               <Repeat size={10} />
               Recurring
            </div>
          )}
        </div>
        <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          <span className="truncate max-w-[80px]">{task.category || 'General'}</span>
          {task.dueDate && (
            <div className="flex items-center gap-1">
              <Calendar size={10} />
              <span>{formatDate(task.dueDate)}</span>
            </div>
          )}
          <PriorityBadge priority={task.priority} />
          {task.completedAt && (
             <span className="text-emerald-500/70 border-l border-slate-100 pl-3">Done at {format(new Date(task.completedAt), 'HH:mm')}</span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button onClick={deleteTask} className="p-1.5 text-slate-300 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors">
          <Trash2 size={14} />
        </button>
        <button className="p-1.5 text-slate-300 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors">
          <MoreVertical size={14} />
        </button>
      </div>
    </motion.div>
  );
}

// --- UI Components ---

function StatCard({ label, value, icon, total }: { label: string; value: string; icon: React.ReactNode; total?: number }) {
  return (
    <Card className="flex flex-col gap-3 py-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">{label}</span>
        <div className="p-1.5 bg-slate-50 rounded-lg">{icon}</div>
      </div>
      <div className="flex items-end gap-2">
        <span className="text-2xl font-bold text-slate-900">{value}</span>
        {total && (
          <span className="text-xs text-slate-400 mb-1">/ {total}</span>
        )}
      </div>
    </Card>
  );
}

function PriorityBadge({ priority }: { priority: string }) {
  const styles = {
    high: 'text-red-600 bg-red-50',
    medium: 'text-amber-600 bg-amber-50',
    low: 'text-emerald-600 bg-emerald-50',
  };
  return (
    <span className={cn(
      "px-1.5 py-0.5 rounded-md font-bold uppercase text-[9px] tracking-wider",
      styles[priority as keyof typeof styles] || 'bg-slate-50 text-slate-500'
    )}>
      {priority}
    </span>
  );
}

function EmptyState({ title, description }: { title: string, description: string }) {
  return (
    <div className="text-center py-20 bg-white/40 border-2 border-dashed border-slate-100 rounded-[2rem] space-y-3">
      <div className="w-16 h-16 bg-slate-50 text-slate-200 rounded-3xl flex items-center justify-center mx-auto mb-4">
        <CheckCircle2 size={32} />
      </div>
      <h3 className="font-bold text-slate-900">{title}</h3>
      <p className="text-slate-400 text-sm max-w-xs mx-auto">{description}</p>
    </div>
  );
}

function ToggleItem({ label, description, defaultOn = false }: { label: string, description: string, defaultOn?: boolean }) {
  const [on, setOn] = useState(defaultOn);
  return (
    <div className="flex items-center justify-between py-2">
      <div>
        <h4 className="text-sm font-semibold text-slate-800">{label}</h4>
        <p className="text-xs text-slate-400">{description}</p>
      </div>
      <button 
        onClick={() => setOn(!on)}
        className={cn(
          "w-10 h-5 rounded-full transition-all relative",
          on ? "bg-sky-500" : "bg-slate-200"
        )}
      >
        <div className={cn(
          "absolute top-1 w-3 h-3 bg-white rounded-full transition-all",
          on ? "right-1" : "left-1"
        )} />
      </button>
    </div>
  );
}

function AddTaskModal({ onClose, userId }: { onClose: () => void, userId: string }) {
  const [title, setTitle] = useState('');
  const [type, setType] = useState<TaskType>('today');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [category, setCategory] = useState('Personal');
  const [dueDate, setDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'tasks'), {
        userId,
        title,
        description: '',
        type,
        priority,
        category,
        dueDate: type === 'scheduled' ? dueDate || new Date().toISOString() : null,
        completed: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      onClose();
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, 'tasks');
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
      />
      <motion.div 
        layoutId="add-task-modal"
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="bg-white rounded-[2rem] shadow-2xl w-full max-w-lg overflow-hidden relative z-10"
      >
        <form onSubmit={handleSubmit} className="p-8 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">New Task</h2>
            <div className="p-2 bg-sky-50 text-sky-600 rounded-xl">
              <Plus size={20} />
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest pl-1 mb-2 block">What needs to be done?</label>
              <input 
                autoFocus
                type="text" 
                placeholder="Pay the electricity bill..." 
                className="w-full bg-slate-50 border-none rounded-2xl px-5 py-4 focus:ring-2 focus:ring-sky-500 text-lg font-medium transition-all"
                value={title}
                onChange={e => setTitle(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
               <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest pl-1 mb-2 block">Priority</label>
                <select 
                  className="w-full bg-slate-50 border-none rounded-xl px-4 py-3 focus:ring-2 focus:ring-sky-500 transition-all font-medium text-slate-700"
                  value={priority}
                  onChange={e => setPriority(e.target.value as any)}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest pl-1 mb-2 block">Category</label>
                <select 
                  className="w-full bg-slate-50 border-none rounded-xl px-4 py-3 focus:ring-2 focus:ring-sky-500 transition-all font-medium text-slate-700"
                  value={category}
                  onChange={e => setCategory(e.target.value)}
                >
                  <option value="Personal">Personal</option>
                  <option value="Work">Work</option>
                  <option value="Health">Health</option>
                  <option value="Finance">Finance</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest pl-1 mb-2 block">Task Type</label>
              <div className="grid grid-cols-3 gap-3">
                 <TypeSelector selected={type === 'today'} icon={<Home size={16}/>} label="Today" onClick={() => setType('today')} />
                 <TypeSelector selected={type === 'scheduled'} icon={<Calendar size={16}/>} label="Scheduled" onClick={() => setType('scheduled')} />
                 <TypeSelector selected={type === 'recurring'} icon={<Repeat size={16}/>} label="Daily" onClick={() => setType('recurring')} />
              </div>
            </div>

            {type === 'scheduled' && (
               <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest pl-1 mb-2 block">Due Date</label>
                <input 
                  type="date"
                  className="w-full bg-slate-50 border-none rounded-xl px-5 py-3 focus:ring-2 focus:ring-sky-500 transition-all font-medium"
                  value={dueDate}
                  onChange={e => setDueDate(e.target.value)}
                />
              </motion.div>
            )}
          </div>

          <div className="flex gap-4 pt-4">
            <Button type="button" variant="ghost" className="flex-1 rounded-2xl py-4" onClick={onClose} disabled={submitting}>Cancel</Button>
            <Button type="submit" className="flex-[2] rounded-2xl py-4 shadow-sky-200" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create Task'}
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

function TypeSelector({ selected, icon, label, onClick }: { selected: boolean, icon: React.ReactNode, label: string, onClick: () => void }) {
  return (
    <button 
      type="button"
      onClick={onClick}
      className={cn(
        "flex flex-col items-center gap-1.5 p-3 rounded-2xl border-2 transition-all shadow-sm",
        selected 
          ? "bg-sky-50 border-sky-500 text-sky-600 shadow-sky-100" 
          : "bg-slate-50 border-transparent text-slate-400 hover:bg-slate-100"
      )}
    >
      {icon}
      <span className="text-[10px] font-bold uppercase tracking-widest">{label}</span>
    </button>
  );
}

function formatDate(date: string): string {
  return format(new Date(date), 'MMM d');
}

