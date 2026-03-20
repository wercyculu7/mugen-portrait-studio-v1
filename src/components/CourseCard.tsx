import React from 'react';
import { Lock, Play } from 'lucide-react';
import { Course } from '@/types';

interface CourseCardProps {
  course: Course;
  onClick: () => void;
}

export function CourseCard({ course, onClick }: CourseCardProps) {
  return (
    <div
      onClick={course.isLocked ? undefined : onClick}
      className={`course-card group ${course.isLocked ? 'opacity-70 cursor-not-allowed' : ''}`}
    >
      {/* Background Image */}
      <img
        src={course.thumbnail}
        alt={course.title}
        className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
      />
      
      {/* Overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent z-10" />
      
      {/* Lock Icon */}
      {course.isLocked && (
        <div className="absolute top-4 right-4 z-20">
          <div className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-sm flex items-center justify-center">
            <Lock className="w-4 h-4 text-muted-foreground" />
          </div>
        </div>
      )}

      {/* Progress Bar */}
      {!course.isLocked && course.progress > 0 && (
        <div className="absolute top-0 left-0 right-0 z-20">
          <div className="h-1 bg-white/10">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${course.progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Content */}
      <div className="absolute bottom-0 left-0 right-0 p-4 z-20">
        <h3 className="font-bold text-lg leading-tight mb-2 uppercase tracking-wide">
          {course.title}
        </h3>
        
        {!course.isLocked && (
          <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center">
              <Play className="w-4 h-4 text-primary-foreground fill-current" />
            </div>
            <span className="text-sm font-medium">
              {course.progress > 0 ? 'Continuar' : 'Começar'}
            </span>
          </div>
        )}
      </div>

      {/* Hover Glow Effect */}
      <div className="absolute inset-0 z-10 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none">
        <div className="absolute inset-0 border-2 border-primary/30 rounded-xl" />
        <div className="absolute inset-0 bg-gradient-to-t from-primary/10 to-transparent" />
      </div>
    </div>
  );
}
