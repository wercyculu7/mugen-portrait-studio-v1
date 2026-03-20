import React, { useState } from 'react';
import { X, Play, Check, Clock, RotateCcw } from 'lucide-react';
import { Module, Lesson } from '@/types';
import { Button } from '@/components/ui/button';

interface ModuleModalProps {
  module: Module;
  courseBanner: string;
  onClose: () => void;
  onLessonComplete: (lessonId: string) => void;
}

export function ModuleModal({ module, courseBanner, onClose, onLessonComplete }: ModuleModalProps) {
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);

  const completedLessons = module.lessons.filter(l => l.isCompleted).length;
  const totalLessons = module.lessons.length;
  const progressPercent = totalLessons > 0 ? (completedLessons / totalLessons) * 100 : 0;

  // Find first incomplete lesson to resume
  const resumeLesson = module.lessons.find(l => !l.isCompleted) || module.lessons[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/80 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative w-full max-w-5xl max-h-[90vh] bg-card rounded-2xl overflow-hidden shadow-2xl animate-scale-in flex flex-col">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 p-2 bg-black/50 hover:bg-black/70 rounded-full transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header with Banner or Video */}
        <div className="relative aspect-video bg-black flex-shrink-0">
          {selectedLesson ? (
            <iframe
              src={selectedLesson.videoUrl}
              className="w-full h-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <>
              <img
                src={courseBanner}
                alt={module.title}
                className="w-full h-full object-cover opacity-50"
              />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-sm text-primary uppercase tracking-wider mb-2">
                  Módulo {module.order}
                </span>
                <h2 className="text-3xl font-bold mb-6 text-center px-4">{module.title}</h2>
                
                {resumeLesson && (
                  <Button
                    variant="neon"
                    size="lg"
                    onClick={() => setSelectedLesson(resumeLesson)}
                  >
                    <RotateCcw className="w-5 h-5 mr-2" />
                    {completedLessons > 0 ? 'Retomar' : 'Começar'}
                  </Button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Progress Bar */}
        <div className="px-6 py-3 border-b border-white/5 flex items-center justify-between bg-black/30">
          <div className="flex-1">
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm text-muted-foreground">
                Seu Progresso: {completedLessons} de {totalLessons}
              </span>
              <span className="text-sm font-semibold text-primary">
                {Math.round(progressPercent)}%
              </span>
            </div>
            <div className="h-2 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-primary to-primary/70 transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
          {selectedLesson && !selectedLesson.isCompleted && (
            <Button
              variant="neon"
              size="sm"
              className="ml-4"
              onClick={() => {
                onLessonComplete(selectedLesson.id);
              }}
            >
              <Check className="w-4 h-4 mr-1" />
              Concluir
            </Button>
          )}
        </div>

        {/* Content: Lessons List */}
        <div className="flex-1 overflow-y-auto p-6">
          <h3 className="text-lg font-semibold mb-4">
            {totalLessons} Aulas neste módulo
          </h3>

          <div className="space-y-2">
            {module.lessons.map((lesson) => (
              <button
                key={lesson.id}
                onClick={() => setSelectedLesson(lesson)}
                className={`w-full flex items-center gap-4 p-4 rounded-xl hover:bg-white/5 transition-colors text-left ${
                  selectedLesson?.id === lesson.id ? 'bg-primary/10 border-l-4 border-primary' : 'border border-white/5'
                }`}
              >
                <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${
                  lesson.isCompleted 
                    ? 'bg-primary text-primary-foreground' 
                    : 'bg-white/10'
                }`}>
                  {lesson.isCompleted ? (
                    <Check className="w-5 h-5" />
                  ) : (
                    <Play className="w-5 h-5 fill-current" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{lesson.title}</p>
                  <p className="text-sm text-muted-foreground">Aula {lesson.order}</p>
                </div>
                <div className="flex items-center gap-1 text-sm text-muted-foreground flex-shrink-0">
                  <Clock className="w-4 h-4" />
                  <span>{lesson.duration}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
