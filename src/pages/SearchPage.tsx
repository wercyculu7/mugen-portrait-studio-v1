import React, { useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, ArrowLeft, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Header } from '@/components/Header';
import { Sidebar } from '@/components/Sidebar';
import { CourseCard } from '@/components/CourseCard';
import { mockCourses } from '@/data/mockData';
import { Input } from '@/components/ui/input';

export default function SearchPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  
  const { isAuthenticated, isLoading } = useAuth();
  
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('home');
  const [searchQuery, setSearchQuery] = useState(initialQuery);

  React.useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      navigate('/');
    }
  }, [isAuthenticated, isLoading, navigate]);

  const filteredCourses = useMemo(() => {
    if (!searchQuery.trim()) return [];
    
    const query = searchQuery.toLowerCase();
    return mockCourses.filter(course =>
      course.title.toLowerCase().includes(query) ||
      course.description.toLowerCase().includes(query) ||
      course.instructor.toLowerCase().includes(query) ||
      course.modules.some(m => 
        m.title.toLowerCase().includes(query) ||
        m.lessons.some(l => l.title.toLowerCase().includes(query))
      )
    );
  }, [searchQuery]);

  const handleCourseClick = (courseId: string) => {
    const course = mockCourses.find(c => c.id === courseId);
    if (course && !course.isLocked) {
      navigate(`/course/${courseId}`);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header onMenuClick={() => setSidebarOpen(true)} overallProgress={0} />
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />

      <main className="pt-20 pb-20 px-4 md:px-6">
        <div className="max-w-4xl mx-auto">
          {/* Back Button */}
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground mb-6 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Voltar ao Dashboard</span>
          </button>

          {/* Search Input */}
          <div className="relative mb-8">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Buscar cursos, módulos ou aulas..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-12 pr-12 h-14 text-lg bg-white/5"
              autoFocus
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-4 top-1/2 -translate-y-1/2 p-1 hover:bg-white/10 rounded-full transition-colors"
              >
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            )}
          </div>

          {/* Results */}
          {searchQuery.trim() ? (
            <>
              <p className="text-muted-foreground mb-4">
                {filteredCourses.length} resultado{filteredCourses.length !== 1 ? 's' : ''} para "{searchQuery}"
              </p>

              {filteredCourses.length > 0 ? (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {filteredCourses.map((course) => (
                    <CourseCard
                      key={course.id}
                      course={course}
                      onClick={() => handleCourseClick(course.id)}
                    />
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 glass-card">
                  <Search className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-semibold mb-2">Nenhum resultado encontrado</h3>
                  <p className="text-muted-foreground">
                    Tente buscar por outros termos ou verifique a ortografia.
                  </p>
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-12 glass-card">
              <Search className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">Busque por conteúdo</h3>
              <p className="text-muted-foreground">
                Digite o nome de um curso, módulo ou aula para encontrar.
              </p>
            </div>
          )}

          {/* Quick suggestions when empty */}
          {!searchQuery.trim() && (
            <div className="mt-8">
              <h3 className="font-semibold mb-3">Sugestões de busca</h3>
              <div className="flex flex-wrap gap-2">
                {['Xadrez', 'Boas-vindas', 'Fundamentos', 'Estratégia', 'Masterclass'].map((term) => (
                  <button
                    key={term}
                    onClick={() => setSearchQuery(term)}
                    className="px-4 py-2 bg-white/5 hover:bg-white/10 rounded-full text-sm transition-colors"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
