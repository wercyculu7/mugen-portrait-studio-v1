import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Send, HelpCircle, MessageSquare, ChevronRight, Plus, Clock, CheckCircle, AlertCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Header } from '@/components/Header';
import { Sidebar } from '@/components/Sidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface Ticket {
  id: string;
  subject: string;
  message: string;
  status: string;
  priority: string;
  created_at: string;
  updated_at: string;
}

interface TicketResponse {
  id: string;
  message: string;
  is_admin_response: boolean;
  created_at: string;
}

const FAQ_ITEMS = [
  {
    question: "Como acesso meus cursos?",
    answer: "Após fazer login, você verá todos os seus cursos disponíveis na página principal. Clique em qualquer curso para ver os módulos e aulas."
  },
  {
    question: "Como funciona o sistema de níveis?",
    answer: "Você ganha XP ao completar aulas e atividades. Conforme acumula XP, seu nível aumenta e você desbloqueia novos cursos e recompensas."
  },
  {
    question: "Posso acessar pelo celular?",
    answer: "Sim! Nossa plataforma é 100% responsiva. Você também pode instalar o app clicando no botão 'Instalar' na parte inferior da tela."
  },
  {
    question: "Como altero minha senha?",
    answer: "Vá em Configurações > Segurança > Alterar Senha. Você receberá um link de redefinição no seu e-mail."
  },
  {
    question: "Como ganho diamantes?",
    answer: "Você ganha diamantes completando missões diárias, atingindo marcos de progresso e participando da comunidade."
  },
];

export default function SupportPage() {
  const navigate = useNavigate();
  const { user, isAuthenticated, isLoading } = useAuth();
  
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'faq' | 'tickets' | 'new'>('faq');
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [responses, setResponses] = useState<TicketResponse[]>([]);
  const [newTicket, setNewTicket] = useState({ subject: '', message: '', priority: 'normal' });
  const [newResponse, setNewResponse] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [expandedFaq, setExpandedFaq] = useState<number | null>(null);

  // Auth redirect disabled for now

  useEffect(() => {
    if (user) {
      fetchTickets();
    }
  }, [user]);

  const fetchTickets = async () => {
    if (!user) return;

    const { data, error } = await supabase
      .from('support_tickets')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (!error) {
      setTickets(data || []);
    }
  };

  const fetchResponses = async (ticketId: string) => {
    const { data } = await supabase
      .from('ticket_responses')
      .select('*')
      .eq('ticket_id', ticketId)
      .order('created_at', { ascending: true });

    setResponses(data || []);
  };

  const handleCreateTicket = async () => {
    if (!newTicket.subject.trim() || !newTicket.message.trim() || !user) return;
    setSubmitting(true);

    const { error } = await supabase
      .from('support_tickets')
      .insert({
        user_id: user.id,
        subject: newTicket.subject.trim(),
        message: newTicket.message.trim(),
        priority: newTicket.priority,
      });

    if (error) {
      toast({
        title: "Erro",
        description: "Não foi possível criar o ticket.",
        variant: "destructive",
      });
    } else {
      setNewTicket({ subject: '', message: '', priority: 'normal' });
      setActiveTab('tickets');
      fetchTickets();
      toast({
        title: "Ticket criado!",
        description: "Nossa equipe responderá em breve.",
      });
    }

    setSubmitting(false);
  };

  const handleOpenTicket = async (ticket: Ticket) => {
    setSelectedTicket(ticket);
    await fetchResponses(ticket.id);
  };

  const handleSendResponse = async () => {
    if (!newResponse.trim() || !user || !selectedTicket) return;

    await supabase
      .from('ticket_responses')
      .insert({
        ticket_id: selectedTicket.id,
        user_id: user.id,
        message: newResponse.trim(),
        is_admin_response: false,
      });

    setNewResponse('');
    fetchResponses(selectedTicket.id);
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'open':
        return <Clock className="w-4 h-4 text-yellow-500" />;
      case 'resolved':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      default:
        return <AlertCircle className="w-4 h-4 text-muted-foreground" />;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'open':
        return 'Aberto';
      case 'resolved':
        return 'Resolvido';
      case 'pending':
        return 'Pendente';
      default:
        return status;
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
        activeTab="support"
        onTabChange={() => {}}
      />

      <main className="pt-20 pb-20 px-4 md:px-6">
        <div className="max-w-2xl mx-auto">
          {/* Back Button */}
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground mb-6 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Voltar ao Dashboard</span>
          </button>

          <h1 className="text-2xl font-bold mb-6">Suporte</h1>

          {/* Tabs */}
          <div className="flex gap-2 mb-6">
            <button
              onClick={() => setActiveTab('faq')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
                activeTab === 'faq' ? 'bg-primary/20 text-primary' : 'hover:bg-white/5'
              }`}
            >
              <HelpCircle className="w-4 h-4" />
              FAQ
            </button>
            <button
              onClick={() => setActiveTab('tickets')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
                activeTab === 'tickets' ? 'bg-primary/20 text-primary' : 'hover:bg-white/5'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              Meus Tickets
            </button>
            <button
              onClick={() => setActiveTab('new')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
                activeTab === 'new' ? 'bg-primary/20 text-primary' : 'hover:bg-white/5'
              }`}
            >
              <Plus className="w-4 h-4" />
              Novo Ticket
            </button>
          </div>

          {/* FAQ */}
          {activeTab === 'faq' && (
            <div className="space-y-3">
              {FAQ_ITEMS.map((item, index) => (
                <div key={index} className="glass-card overflow-hidden">
                  <button
                    onClick={() => setExpandedFaq(expandedFaq === index ? null : index)}
                    className="w-full p-4 flex items-center justify-between text-left"
                  >
                    <span className="font-medium">{item.question}</span>
                    <ChevronRight className={`w-5 h-5 transition-transform ${expandedFaq === index ? 'rotate-90' : ''}`} />
                  </button>
                  {expandedFaq === index && (
                    <div className="px-4 pb-4 text-muted-foreground">
                      {item.answer}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Tickets List */}
          {activeTab === 'tickets' && (
            <div className="space-y-3">
              {tickets.map(ticket => (
                <div
                  key={ticket.id}
                  onClick={() => handleOpenTicket(ticket)}
                  className="glass-card p-4 cursor-pointer hover:bg-white/5 transition-colors"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <h3 className="font-semibold mb-1">{ticket.subject}</h3>
                      <p className="text-sm text-muted-foreground line-clamp-2">{ticket.message}</p>
                    </div>
                    <div className="flex items-center gap-2 ml-4">
                      {getStatusIcon(ticket.status)}
                      <span className="text-sm">{getStatusLabel(ticket.status)}</span>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    {formatDistanceToNow(new Date(ticket.created_at), { addSuffix: true, locale: ptBR })}
                  </p>
                </div>
              ))}

              {tickets.length === 0 && (
                <div className="text-center py-12 glass-card">
                  <p className="text-muted-foreground">Você não tem tickets abertos.</p>
                  <Button variant="neon" className="mt-4" onClick={() => setActiveTab('new')}>
                    Criar Ticket
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* New Ticket */}
          {activeTab === 'new' && (
            <div className="glass-card p-6">
              <h2 className="text-lg font-semibold mb-4">Criar Novo Ticket</h2>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">Assunto</label>
                  <Input
                    value={newTicket.subject}
                    onChange={(e) => setNewTicket(prev => ({ ...prev, subject: e.target.value }))}
                    placeholder="Ex: Problema com acesso ao curso"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2">Prioridade</label>
                  <select
                    value={newTicket.priority}
                    onChange={(e) => setNewTicket(prev => ({ ...prev, priority: e.target.value }))}
                    className="w-full px-4 py-2 rounded-lg bg-white/5 border border-white/10 focus:border-primary/50 focus:outline-none"
                  >
                    <option value="low">Baixa</option>
                    <option value="normal">Normal</option>
                    <option value="high">Alta</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2">Descrição do Problema</label>
                  <textarea
                    value={newTicket.message}
                    onChange={(e) => setNewTicket(prev => ({ ...prev, message: e.target.value }))}
                    placeholder="Descreva detalhadamente seu problema ou dúvida..."
                    rows={5}
                    className="w-full px-4 py-3 rounded-lg bg-white/5 border border-white/10 focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
                  />
                </div>

                <Button
                  variant="neon"
                  className="w-full"
                  onClick={handleCreateTicket}
                  disabled={submitting || !newTicket.subject.trim() || !newTicket.message.trim()}
                >
                  {submitting ? (
                    <div className="w-5 h-5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                  ) : (
                    <>
                      <Send className="w-4 h-4 mr-2" />
                      Enviar Ticket
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Ticket Detail Modal */}
      {selectedTicket && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center">
          <div className="w-full sm:max-w-lg bg-card rounded-t-2xl sm:rounded-2xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-4 border-b border-white/10 flex justify-between items-start">
              <div>
                <h3 className="font-semibold">{selectedTicket.subject}</h3>
                <div className="flex items-center gap-2 mt-1">
                  {getStatusIcon(selectedTicket.status)}
                  <span className="text-sm text-muted-foreground">{getStatusLabel(selectedTicket.status)}</span>
                </div>
              </div>
              <button onClick={() => setSelectedTicket(null)} className="text-muted-foreground hover:text-foreground">
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Original message */}
              <div className="bg-white/5 rounded-lg p-3">
                <p className="text-sm">{selectedTicket.message}</p>
                <p className="text-xs text-muted-foreground mt-2">
                  {formatDistanceToNow(new Date(selectedTicket.created_at), { addSuffix: true, locale: ptBR })}
                </p>
              </div>

              {/* Responses */}
              {responses.map(response => (
                <div
                  key={response.id}
                  className={`rounded-lg p-3 ${
                    response.is_admin_response ? 'bg-primary/10 ml-4' : 'bg-white/5 mr-4'
                  }`}
                >
                  <p className="text-xs text-muted-foreground mb-1">
                    {response.is_admin_response ? 'Suporte' : 'Você'}
                  </p>
                  <p className="text-sm">{response.message}</p>
                  <p className="text-xs text-muted-foreground mt-2">
                    {formatDistanceToNow(new Date(response.created_at), { addSuffix: true, locale: ptBR })}
                  </p>
                </div>
              ))}
            </div>

            {selectedTicket.status !== 'resolved' && (
              <div className="p-4 border-t border-white/10 flex gap-2">
                <Input
                  value={newResponse}
                  onChange={(e) => setNewResponse(e.target.value)}
                  placeholder="Digite sua resposta..."
                  onKeyPress={(e) => e.key === 'Enter' && handleSendResponse()}
                />
                <Button variant="neon" size="sm" onClick={handleSendResponse}>
                  <Send className="w-4 h-4" />
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
