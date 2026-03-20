import React, { useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Play, ChevronLeft, ChevronRight } from 'lucide-react';
import { mockCourses } from '@/data/mockData';
import { useAuth } from '@/contexts/AuthContext';
import { Header } from '@/components/Header';
import { Sidebar } from '@/components/Sidebar';
import { ModuleCard } from '@/components/ModuleCard';
import { ModuleModal } from '@/components/ModuleModal';
import { Module } from '@/types';
import { toast } from '@/hooks/use-toast';

export default function CoursePage() {
  const { courseId } = useParams<{ courseId: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, isLoading, updateUserProgress } = useAuth();
  
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('home');
  const [selectedModule, setSelectedModule] = useState<Module | null>(null);
  const [course, setCourse] = useState(() => mockCourses.find(c => c.id === courseId));
  const scrollRef = useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      navigate('/');
    }
  }, [isAuthenticated, isLoading, navigate]);

  if (!course) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">Curso não encontrado</h1>
          <button
            onClick={() => navigate('/dashboard')}
            className="text-primary hover:underline"
          >
            Voltar ao Dashboard
          </button>
        </div>
      </div>
    );
  }

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = 300;
      scrollRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth',
      });
    }
  };

  const handleLessonComplete = (lessonId: string) => {
    setCourse(prevCourse => {
      if (!prevCourse) return prevCourse;
      return {
        ...prevCourse,
        modules: prevCourse.modules.map(module => ({
          ...module,
          lessons: module.lessons.map(lesson =>
            lesson.id === lessonId
              ? { ...lesson, isCompleted: true }
              : lesson
          ),
        })),
      };
    });

    // Update selected module
    if (selectedModule) {
      setSelectedModule(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          lessons: prev.lessons.map(lesson =>
            lesson.id === lessonId
              ? { ...lesson, isCompleted: true }
              : lesson
          ),
        };
      });
    }

    updateUserProgress(25);

    toast({
      title: "Aula Concluída! 🎉",
      description: "+25 XP ganhos",
    });
  };

  // Calculate progress
  const totalLessons = course.modules.reduce((acc, m) => acc + m.lessons.length, 0);
  const completedLessons = course.modules.reduce(
    (acc, m) => acc + m.lessons.filter(l => l.isCompleted).length,
    0
  );
  const overallProgress = totalLessons > 0 ? (completedLessons / totalLessons) * 100 : 0;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header onMenuClick={() => setSidebarOpen(true)} overallProgress={overallProgress} />
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />

      <main className="pt-16 pb-20">
        {/* Banner */}
        <div className="relative h-64 md:h-80 lg:h-96 overflow-hidden">
          <img
            src={course.banner || course.thumbnail}
            alt={course.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-transparent" />
          
          {/* Back Button */}
          <button
            onClick={() => navigate('/dashboard')}
            className="absolute top-4 left-4 flex items-center gap-2 px-4 py-2 bg-black/50 hover:bg-black/70 rounded-full transition-colors backdrop-blur-sm"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="hidden sm:inline">Voltar</span>
          </button>

          {/* Course Info */}
          <div className="absolute bottom-0 left-0 right-0 p-6 md:p-8">
            <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-2">{course.title}</h1>
            <p className="text-muted-foreground max-w-2xl mb-4">{course.description}</p>
            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              <span>{course.totalModules} Módulos</span>
              <span>•</span>
              <span>{course.totalLessons} Aulas</span>
              <span>•</span>
              <span>{course.totalDuration}</span>
              <span>•</span>
              <span>Por {course.instructor}</span>
            </div>

            {/* Progress Bar */}
            <div className="mt-4 max-w-md">
              <div className="flex items-center justify-between mb-1 text-sm">
                <span className="text-muted-foreground">Progresso</span>
                <span className="text-primary font-semibold">{Math.round(overallProgress)}%</span>
              </div>
              <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-primary to-primary/70 transition-all duration-500"
                  style={{ width: `${overallProgress}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Modules Section */}
        <section className="py-8 px-6">
          <h2 className="text-xl font-bold mb-6">Módulos do Curso</h2>

          <div className="relative group">
            {/* Scroll Buttons */}
            {course.modules.length > 3 && (
              <>
                <button
                  onClick={() => scroll('left')}
                  className="absolute left-0 top-1/2 -translate-y-1/2 z-10 w-12 h-12 bg-black/80 hover:bg-black rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity -translate-x-1/2"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  onClick={() => scroll('right')}
                  className="absolute right-0 top-1/2 -translate-y-1/2 z-10 w-12 h-12 bg-black/80 hover:bg-black rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity translate-x-1/2"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}

            {/* Modules Carousel */}
            <div
              ref={scrollRef}
              className="flex gap-4 overflow-x-auto scrollbar-hide pb-4 snap-x snap-mandatory"
            >
              {course.modules.map((module) => (
                <div
                  key={module.id}
                  className="flex-shrink-0 w-64 sm:w-72 md:w-80 snap-start"
                >
                  <ModuleCard
                    module={module}
                    onClick={() => setSelectedModule(module)}
                  />
                </div>
              ))}
            </div>
          </div>

          {course.modules.length === 0 && (
            <div className="text-center py-12 glass-card">
              <p className="text-muted-foreground">
                Os módulos deste curso serão liberados em breve.
              </p>
            </div>
          )}
        </section>
      </main>

      {/* Module Modal */}
      {selectedModule && (
        <ModuleModal
          module={selectedModule}
          courseBanner={course.banner || course.thumbnail}
          onClose={() => setSelectedModule(null)}
          onLessonComplete={handleLessonComplete}
        />
      )}
    </div>
  );
}
