import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Users, BookOpen, MessageSquare, BarChart3, Plus, Edit, Trash2, Check, X, Shield } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Header } from '@/components/Header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

interface User {
  id: string;
  user_id: string;
  name: string;
  email: string | null;
  level: number;
  xp: number;
}

interface Comment {
  id: string;
  content: string;
  is_approved: boolean;
  created_at: string;
  user_name?: string;
  lesson_title?: string;
}

export default function AdminPage() {
  const navigate = useNavigate();
  const { user, isAdmin, isLoading } = useAuth();
  
  const [activeTab, setActiveTab] = useState<'users' | 'courses' | 'comments' | 'stats'>('users');
  const [users, setUsers] = useState<User[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalCourses: 0,
    totalLessons: 0,
    pendingComments: 0,
  });

  useEffect(() => {
    if (!isLoading && (!user || !isAdmin)) {
      toast({
        title: "Acesso negado",
        description: "Você não tem permissão para acessar esta página.",
        variant: "destructive",
      });
      navigate('/dashboard');
    }
  }, [user, isAdmin, isLoading, navigate]);

  useEffect(() => {
    if (isAdmin) {
      fetchData();
    }
  }, [isAdmin, activeTab]);

  const fetchData = async () => {
    // Fetch users
    const { data: usersData } = await supabase
      .from('profiles')
      .select('*')
      .order('xp', { ascending: false });
    setUsers(usersData || []);

    // Fetch pending comments
    const { data: commentsData } = await supabase
      .from('comments')
      .select('*')
      .eq('is_approved', false)
      .order('created_at', { ascending: false });
    setComments(commentsData || []);

    // Fetch stats
    const { count: usersCount } = await supabase
      .from('profiles')
      .select('*', { count: 'exact', head: true });

    const { count: coursesCount } = await supabase
      .from('courses')
      .select('*', { count: 'exact', head: true });

    const { count: lessonsCount } = await supabase
      .from('lessons')
      .select('*', { count: 'exact', head: true });

    const { count: pendingCount } = await supabase
      .from('comments')
      .select('*', { count: 'exact', head: true })
      .eq('is_approved', false);

    setStats({
      totalUsers: usersCount || 0,
      totalCourses: coursesCount || 0,
      totalLessons: lessonsCount || 0,
      pendingComments: pendingCount || 0,
    });
  };

  const handleApproveComment = async (commentId: string) => {
    const { error } = await supabase
      .from('comments')
      .update({ is_approved: true })
      .eq('id', commentId);

    if (!error) {
      setComments(prev => prev.filter(c => c.id !== commentId));
      toast({
        title: "Comentário aprovado!",
      });
    }
  };

  const handleRejectComment = async (commentId: string) => {
    const { error } = await supabase
      .from('comments')
      .delete()
      .eq('id', commentId);

    if (!error) {
      setComments(prev => prev.filter(c => c.id !== commentId));
      toast({
        title: "Comentário rejeitado",
      });
    }
  };

  const handlePromoteToAdmin = async (userId: string) => {
    const { error } = await supabase
      .from('user_roles')
      .insert({ user_id: userId, role: 'admin' });

    if (!error) {
      toast({
        title: "Usuário promovido a admin!",
      });
    } else if (error.code === '23505') {
      toast({
        title: "Usuário já é admin",
        variant: "destructive",
      });
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAdmin) {
    return null;
  }

  return (
    <div className="min-h-screen bg-background">
      <Header onMenuClick={() => {}} overallProgress={0} />

      <main className="pt-20 pb-20 px-4 md:px-6">
        <div className="max-w-6xl mx-auto">
          {/* Back Button */}
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground mb-6 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Voltar ao Dashboard</span>
          </button>

          <div className="flex items-center gap-3 mb-6">
            <Shield className="w-8 h-8 text-primary" />
            <h1 className="text-2xl font-bold">Painel Administrativo</h1>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            <div className="glass-card p-4 text-center">
              <Users className="w-8 h-8 text-primary mx-auto mb-2" />
              <p className="text-2xl font-bold">{stats.totalUsers}</p>
              <p className="text-sm text-muted-foreground">Usuários</p>
            </div>
            <div className="glass-card p-4 text-center">
              <BookOpen className="w-8 h-8 text-primary mx-auto mb-2" />
              <p className="text-2xl font-bold">{stats.totalCourses}</p>
              <p className="text-sm text-muted-foreground">Cursos</p>
            </div>
            <div className="glass-card p-4 text-center">
              <BarChart3 className="w-8 h-8 text-primary mx-auto mb-2" />
              <p className="text-2xl font-bold">{stats.totalLessons}</p>
              <p className="text-sm text-muted-foreground">Aulas</p>
            </div>
            <div className="glass-card p-4 text-center">
              <MessageSquare className="w-8 h-8 text-yellow-500 mx-auto mb-2" />
              <p className="text-2xl font-bold">{stats.pendingComments}</p>
              <p className="text-sm text-muted-foreground">Comentários Pendentes</p>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
            <button
              onClick={() => setActiveTab('users')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg whitespace-nowrap transition-colors ${
                activeTab === 'users' ? 'bg-primary/20 text-primary' : 'hover:bg-white/5'
              }`}
            >
              <Users className="w-4 h-4" />
              Usuários
            </button>
            <button
              onClick={() => setActiveTab('comments')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg whitespace-nowrap transition-colors ${
                activeTab === 'comments' ? 'bg-primary/20 text-primary' : 'hover:bg-white/5'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              Comentários ({stats.pendingComments})
            </button>
            <button
              onClick={() => setActiveTab('courses')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg whitespace-nowrap transition-colors ${
                activeTab === 'courses' ? 'bg-primary/20 text-primary' : 'hover:bg-white/5'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              Cursos
            </button>
          </div>

          {/* Users Tab */}
          {activeTab === 'users' && (
            <div className="glass-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b border-white/10">
                    <tr>
                      <th className="text-left p-4">Nome</th>
                      <th className="text-left p-4">Email</th>
                      <th className="text-center p-4">Nível</th>
                      <th className="text-center p-4">XP</th>
                      <th className="text-center p-4">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map(u => (
                      <tr key={u.id} className="border-b border-white/5 hover:bg-white/5">
                        <td className="p-4">{u.name || 'Sem nome'}</td>
                        <td className="p-4 text-muted-foreground">{u.email}</td>
                        <td className="p-4 text-center">{u.level}</td>
                        <td className="p-4 text-center">{u.xp}</td>
                        <td className="p-4 text-center">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handlePromoteToAdmin(u.user_id)}
                          >
                            <Shield className="w-4 h-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Comments Tab */}
          {activeTab === 'comments' && (
            <div className="space-y-4">
              {comments.map(comment => (
                <div key={comment.id} className="glass-card p-4">
                  <p className="mb-2">{comment.content}</p>
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-muted-foreground">
                      {new Date(comment.created_at).toLocaleDateString('pt-BR')}
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleApproveComment(comment.id)}
                        className="text-green-500 hover:text-green-400"
                      >
                        <Check className="w-4 h-4 mr-1" />
                        Aprovar
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRejectComment(comment.id)}
                        className="text-red-500 hover:text-red-400"
                      >
                        <X className="w-4 h-4 mr-1" />
                        Rejeitar
                      </Button>
                    </div>
                  </div>
                </div>
              ))}

              {comments.length === 0 && (
                <div className="text-center py-12 glass-card">
                  <MessageSquare className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">Nenhum comentário pendente de aprovação.</p>
                </div>
              )}
            </div>
          )}

          {/* Courses Tab */}
          {activeTab === 'courses' && (
            <div className="glass-card p-6 text-center">
              <BookOpen className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground mb-4">
                Gerencie cursos, módulos e aulas diretamente no banco de dados ou através da API.
              </p>
              <p className="text-sm text-muted-foreground">
                Para adicionar ou editar cursos, use o painel do banco de dados.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
