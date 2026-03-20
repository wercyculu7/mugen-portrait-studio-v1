export interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  level: number;
  xp: number;
  diamonds: number;
  badges: Badge[];
  createdAt: Date;
}

export interface Badge {
  id: string;
  name: string;
  icon: string;
  description: string;
  unlockedAt?: Date;
}

export interface Course {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  banner?: string;
  instructor: string;
  totalModules: number;
  totalLessons: number;
  totalDuration: string;
  isLocked: boolean;
  progress: number;
  modules: Module[];
}

export interface Module {
  id: string;
  title: string;
  order: number;
  lessons: Lesson[];
  isExpanded?: boolean;
}

export interface Lesson {
  id: string;
  title: string;
  duration: string;
  videoUrl: string;
  thumbnail?: string;
  isCompleted: boolean;
  order: number;
}

export interface Progress {
  lessonId: string;
  completed: boolean;
  watchedSeconds: number;
  completedAt?: Date;
}

export interface LevelInfo {
  level: number;
  name: string;
  minXp: number;
  maxXp: number;
  color: string;
}

export const LEVELS: LevelInfo[] = [
  { level: 1, name: 'Iniciante', minXp: 0, maxXp: 100, color: 'level-bronze' },
  { level: 2, name: 'Aprendiz', minXp: 100, maxXp: 300, color: 'level-bronze' },
  { level: 3, name: 'Praticante', minXp: 300, maxXp: 600, color: 'level-silver' },
  { level: 4, name: 'Intermediário', minXp: 600, maxXp: 1000, color: 'level-silver' },
  { level: 5, name: 'Avançado', minXp: 1000, maxXp: 1500, color: 'level-gold' },
  { level: 6, name: 'Expert', minXp: 1500, maxXp: 2100, color: 'level-gold' },
  { level: 7, name: 'Mestre', minXp: 2100, maxXp: 2800, color: 'level-diamond' },
  { level: 8, name: 'Lenda', minXp: 2800, maxXp: 9999, color: 'level-diamond' },
];
