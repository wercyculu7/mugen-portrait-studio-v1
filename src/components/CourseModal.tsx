import React, { useState } from 'react';
import { X, Play, ChevronDown, ChevronUp, Check, Clock } from 'lucide-react';
import { Course, Lesson, Module } from '@/types';
import { Button } from '@/components/ui/button';

interface CourseModalProps {
  course: Course;
  onClose: () => void;
  onLessonComplete: (lessonId: string) => void;
}

export function CourseModal({ course, onClose, onLessonComplete }: CourseModalProps) {
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const [expandedModules, setExpandedModules] = useState<string[]>([course.modules[0]?.id || '']);

  const toggleModule = (moduleId: string) => {
    setExpandedModules(prev =>
      prev.includes(moduleId)
        ? prev.filter(id => id !== moduleId)
        : [...prev, moduleId]
    );
  };

  const completedLessons = course.modules.reduce(
    (acc, module) => acc + module.lessons.filter(l => l.isCompleted).length,
    0
  );

  const totalLessons = course.modules.reduce(
    (acc, module) => acc + module.lessons.length,
    0
  );

  const progressPercent = totalLessons > 0 ? (completedLessons / totalLessons) * 100 : 0;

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
                src={course.banner || course.thumbnail}
                alt={course.title}
                className="w-full h-full object-cover opacity-50"
              />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <h2 className="text-3xl font-bold mb-4 text-center px-4">{course.title}</h2>
                <p className="text-muted-foreground mb-6 text-center px-4 max-w-xl">
                  {course.description}
                </p>
                {course.modules[0]?.lessons[0] && (
                  <Button
                    variant="neon"
                    size="lg"
                    onClick={() => setSelectedLesson(course.modules[0].lessons[0])}
                  >
                    <Play className="w-5 h-5 mr-2 fill-current" />
                    Assistir Agora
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
          {selectedLesson && (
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

        {/* Content: Module List */}
        <div className="flex-1 overflow-y-auto p-6">
          <h3 className="text-lg font-semibold mb-4">
            {course.totalModules} Módulos • {course.totalLessons} Aulas • {course.totalDuration}
          </h3>

          <div className="space-y-3">
            {course.modules.map((module) => (
              <ModuleAccordion
                key={module.id}
                module={module}
                isExpanded={expandedModules.includes(module.id)}
                onToggle={() => toggleModule(module.id)}
                onSelectLesson={setSelectedLesson}
                selectedLessonId={selectedLesson?.id}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

interface ModuleAccordionProps {
  module: Module;
  isExpanded: boolean;
  onToggle: () => void;
  onSelectLesson: (lesson: Lesson) => void;
  selectedLessonId?: string;
}

function ModuleAccordion({ module, isExpanded, onToggle, onSelectLesson, selectedLessonId }: ModuleAccordionProps) {
  const completedCount = module.lessons.filter(l => l.isCompleted).length;

  return (
    <div className="border border-white/10 rounded-xl overflow-hidden bg-white/5">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between p-4 hover:bg-white/5 transition-colors"
      >
        <div className="flex items-center gap-3">
          <span className="font-semibold">{module.title}</span>
          <span className="text-sm text-muted-foreground">
            {completedCount}/{module.lessons.length}
          </span>
        </div>
        {isExpanded ? (
          <ChevronUp className="w-5 h-5 text-muted-foreground" />
        ) : (
          <ChevronDown className="w-5 h-5 text-muted-foreground" />
        )}
      </button>

      {isExpanded && (
        <div className="border-t border-white/5">
          {module.lessons.map((lesson) => (
            <button
              key={lesson.id}
              onClick={() => onSelectLesson(lesson)}
              className={`w-full flex items-center gap-4 p-4 hover:bg-white/5 transition-colors text-left ${
                selectedLessonId === lesson.id ? 'bg-primary/10 border-l-2 border-primary' : ''
              }`}
            >
              <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                lesson.isCompleted 
                  ? 'bg-primary text-primary-foreground' 
                  : 'bg-white/10'
              }`}>
                {lesson.isCompleted ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Play className="w-4 h-4 fill-current" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{lesson.title}</p>
              </div>
              <div className="flex items-center gap-1 text-sm text-muted-foreground flex-shrink-0">
                <Clock className="w-4 h-4" />
                <span>{lesson.duration}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
