import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Header } from '@/components/Header';
import { Sidebar } from '@/components/Sidebar';
import { WelcomeSection } from '@/components/WelcomeSection';
import { CoursesSection } from '@/components/CoursesSection';
import { GamificationPanel } from '@/components/GamificationPanel';
import { VideoModal } from '@/components/VideoModal';
import { Course } from '@/types';
import { mockCourses } from '@/data/mockData';

export default function Dashboard() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading } = useAuth();
  
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('home');
  const [courses] = useState<Course[]>(mockCourses);
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);

  // Login desabilitado temporariamente - não redirecionar
  // useEffect(() => {
  //   if (!isLoading && !isAuthenticated) {
  //     navigate('/login');
  //   }
  // }, [isAuthenticated, isLoading, navigate]);

  const handleCourseClick = (course: Course) => {
    if (!course.isLocked) {
      navigate(`/course/${course.id}`);
    }
  };

  const handleWatchWelcome = () => {
    setIsVideoModalOpen(true);
  };

  // Calculate overall progress
  const totalLessons = courses.reduce(
    (acc, course) => acc + course.modules.reduce((a, m) => a + m.lessons.length, 0),
    0
  );
  const completedLessons = courses.reduce(
    (acc, course) => acc + course.modules.reduce((a, m) => a + m.lessons.filter(l => l.isCompleted).length, 0),
    0
  );
  const overallProgress = totalLessons > 0 ? (completedLessons / totalLessons) * 100 : 0;

  const unlockedCourses = courses.filter(c => !c.isLocked);
  const lockedCourses = courses.filter(c => c.isLocked);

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

      {/* Video Modal */}
      <VideoModal 
        isOpen={isVideoModalOpen} 
        onClose={() => setIsVideoModalOpen(false)}
        title="Boas-Vindas à Comunidade Classe A"
      />

      <main className="pt-16">
        {activeTab === 'home' && (
          <>
            <WelcomeSection onWatchWelcome={handleWatchWelcome} />
            
            <div className="border-t border-white/5">
              <CoursesSection
                title="Seus Cursos"
                subtitle="Continue de onde parou"
                courses={unlockedCourses}
                onCourseClick={handleCourseClick}
              />

              {lockedCourses.length > 0 && (
                <CoursesSection
                  title="Em Breve"
                  subtitle="Novos cursos serão liberados conforme seu progresso"
                  courses={lockedCourses}
                  onCourseClick={handleCourseClick}
                />
              )}
            </div>
          </>
        )}

        {activeTab === 'gamification' && <GamificationPanel />}

        {activeTab === 'account' && (
          <div className="min-h-screen pt-20 px-6 pb-8">
            <div className="max-w-2xl mx-auto glass-card p-8">
              <h1 className="text-2xl font-bold mb-6">Minha Conta</h1>
              <p className="text-muted-foreground">
                Gerencie suas informações pessoais e preferências.
              </p>
            </div>
          </div>
        )}

        {activeTab === 'community' && (
          <div className="min-h-screen pt-20 px-6 pb-8">
            <div className="max-w-2xl mx-auto glass-card p-8">
              <h1 className="text-2xl font-bold mb-6">Comunidade</h1>
              <p className="text-muted-foreground">
                Conecte-se com outros membros e participe das discussões.
              </p>
            </div>
          </div>
        )}

        {activeTab === 'support' && (
          <div className="min-h-screen pt-20 px-6 pb-8">
            <div className="max-w-2xl mx-auto glass-card p-8">
              <h1 className="text-2xl font-bold mb-6">Suporte</h1>
              <p className="text-muted-foreground">
                Precisa de ajuda? Entre em contato com nossa equipe.
              </p>
            </div>
          </div>
        )}
      </main>

      {/* Install Banner */}
      <div className="fixed bottom-0 left-0 right-0 bg-card/95 backdrop-blur-sm border-t border-white/5 py-3 px-4 flex items-center justify-between z-40">
        <p className="text-sm">
          Instale nosso aplicativo ❤️ Clique no botão para instalar.
        </p>
        <button className="px-4 py-2 bg-primary text-primary-foreground rounded-lg font-semibold text-sm hover:bg-primary/90 transition-colors">
          Instalar
        </button>
      </div>
    </div>
  );
}
