import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

interface Lesson {
  id: string;
  module_id: string;
  title: string;
  description: string | null;
  video_url: string | null;
  thumbnail: string | null;
  duration: string | null;
  order: number;
  isCompleted?: boolean;
}

interface Module {
  id: string;
  course_id: string;
  title: string;
  description: string | null;
  thumbnail: string | null;
  order: number;
  lessons: Lesson[];
}

interface Course {
  id: string;
  title: string;
  description: string | null;
  thumbnail: string | null;
  banner: string | null;
  instructor: string | null;
  total_duration: string | null;
  is_locked: boolean;
  required_level: number;
  order: number;
  modules: Module[];
  progress?: number;
  totalLessons?: number;
  completedLessons?: number;
}

export function useCourses() {
  const { user, profile } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [userProgress, setUserProgress] = useState<Record<string, boolean>>({});

  const fetchCourses = useCallback(async () => {
    setIsLoading(true);

    // Fetch courses with modules and lessons
    const { data: coursesData, error: coursesError } = await supabase
      .from('courses')
      .select(`
        *,
        modules (
          *,
          lessons (*)
        )
      `)
      .order('order', { ascending: true });

    if (coursesError) {
      console.error('Error fetching courses:', coursesError);
      setIsLoading(false);
      return;
    }

    // Fetch user progress if logged in
    let progressMap: Record<string, boolean> = {};
    if (user) {
      const { data: progressData } = await supabase
        .from('user_progress')
        .select('lesson_id, completed')
        .eq('user_id', user.id);

      if (progressData) {
        progressMap = progressData.reduce((acc, p) => {
          acc[p.lesson_id] = p.completed;
          return acc;
        }, {} as Record<string, boolean>);
      }
      setUserProgress(progressMap);
    }

    // Process courses with progress
    const processedCourses: Course[] = (coursesData || []).map(course => {
      const modules = (course.modules || [])
        .sort((a: any, b: any) => a.order - b.order)
        .map((module: any) => ({
          ...module,
          lessons: (module.lessons || [])
            .sort((a: any, b: any) => a.order - b.order)
            .map((lesson: any) => ({
              ...lesson,
              isCompleted: progressMap[lesson.id] || false,
            })),
        }));

      const totalLessons = modules.reduce((acc: number, m: Module) => acc + m.lessons.length, 0);
      const completedLessons = modules.reduce(
        (acc: number, m: Module) => acc + m.lessons.filter(l => l.isCompleted).length,
        0
      );
      const progress = totalLessons > 0 ? (completedLessons / totalLessons) * 100 : 0;

      // Check if course should be locked based on user level
      const isLocked = profile ? course.required_level > profile.level : course.is_locked;

      return {
        ...course,
        modules,
        totalLessons,
        completedLessons,
        progress,
        is_locked: isLocked,
      };
    });

    setCourses(processedCourses);
    setIsLoading(false);
  }, [user, profile]);

  useEffect(() => {
    fetchCourses();
  }, [fetchCourses]);

  const markLessonComplete = async (lessonId: string): Promise<boolean> => {
    if (!user) return false;

    const { error } = await supabase
      .from('user_progress')
      .upsert({
        user_id: user.id,
        lesson_id: lessonId,
        completed: true,
        completed_at: new Date().toISOString(),
      }, {
        onConflict: 'user_id,lesson_id',
      });

    if (error) {
      console.error('Error marking lesson complete:', error);
      return false;
    }

    // Update local state
    setUserProgress(prev => ({ ...prev, [lessonId]: true }));
    
    // Refresh courses to update progress
    fetchCourses();
    
    return true;
  };

  const getCourseById = (courseId: string): Course | undefined => {
    return courses.find(c => c.id === courseId);
  };

  return {
    courses,
    isLoading,
    markLessonComplete,
    getCourseById,
    refresh: fetchCourses,
    userProgress,
  };
}
