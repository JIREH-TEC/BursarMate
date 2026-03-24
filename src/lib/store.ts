import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export interface User {
  id: string;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  role: {
    id: string;
    name: string;
    displayName: string;
    permissions: string;
  };
  isActive: boolean;
  lastLogin: string | null;
  createdAt: string;
}

export interface SchoolSettings {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  logo: string | null;
  motto: string | null;
  currentTerm: string | null;
  academicYear: string | null;
  setupComplete: boolean;
}

interface AppState {
  // Auth state
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  
  // School settings
  schoolSettings: SchoolSettings | null;
  setupComplete: boolean;
  
  // UI state
  sidebarOpen: boolean;
  activeModule: string;
  
  // Actions
  setUser: (user: User | null) => void;
  setToken: (token: string | null) => void;
  login: (user: User, token: string) => void;
  logout: () => void;
  setSchoolSettings: (settings: SchoolSettings) => void;
  setSetupComplete: (complete: boolean) => void;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  setActiveModule: (module: string) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      // Initial state
      user: null,
      token: null,
      isAuthenticated: false,
      schoolSettings: null,
      setupComplete: false,
      sidebarOpen: true,
      activeModule: 'dashboard',
      
      // Actions
      setUser: (user) => set({ user, isAuthenticated: !!user }),
      setToken: (token) => set({ token }),
      login: (user, token) => set({ user, token, isAuthenticated: true }),
      logout: () => set({ user: null, token: null, isAuthenticated: false }),
      setSchoolSettings: (settings) => set({ schoolSettings: settings, setupComplete: settings?.setupComplete }),
      setSetupComplete: (complete) => set({ setupComplete: complete }),
      toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
      setSidebarOpen: (open) => set({ sidebarOpen: open }),
      setActiveModule: (module) => set({ activeModule: module }),
    }),
    {
      name: 'bursarmate-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
        schoolSettings: state.schoolSettings,
        setupComplete: state.setupComplete,
        sidebarOpen: state.sidebarOpen,
      }),
    }
  )
);

// Navigation items for sidebar
export const navigationItems = [
  { id: 'dashboard', label: 'Dashboard', icon: 'LayoutDashboard', module: 'reports' },
  { id: 'students', label: 'Student Financials', icon: 'GraduationCap', module: 'students' },
  { id: 'bookshop', label: 'Bookshop & Stock', icon: 'BookOpen', module: 'bookshop' },
  { id: 'salary', label: 'Staff Salaries', icon: 'Users', module: 'salary' },
  { id: 'expenses', label: 'Expenses', icon: 'Receipt', module: 'expenses' },
  { id: 'assets', label: 'Asset Register', icon: 'Package', module: 'assets' },
  { id: 'reports', label: 'Reports', icon: 'BarChart3', module: 'reports' },
  { id: 'audit', label: 'Audit Trail', icon: 'ClipboardList', module: 'audit' },
  { id: 'users', label: 'User Management', icon: 'UserCog', module: 'users', adminOnly: true },
  { id: 'settings', label: 'Settings', icon: 'Settings', module: 'settings' },
];

// Quick stats for dashboard
export interface QuickStat {
  label: string;
  value: string | number;
  change?: number;
  trend?: 'up' | 'down' | 'neutral';
  color: string;
  icon: string;
}
