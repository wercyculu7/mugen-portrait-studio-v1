import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Course } from '@/types';
import { CourseCard } from './CourseCard';

interface CoursesSectionProps {
  title: string;
  subtitle?: string;
  courses: Course[];
  onCourseClick: (course: Course) => void;
}

export function CoursesSection({ title, subtitle, courses, onCourseClick }: CoursesSectionProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = 300;
      scrollRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth',
      });
    }
  };

  return (
    <section className="py-8 px-6">
      <div className="mb-6">
        <h2 className="text-xl font-bold mb-1">{title}</h2>
        {subtitle && (
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        )}
      </div>

      <div className="relative group">
        {/* Scroll Buttons */}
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

        {/* Courses Carousel */}
        <div
          ref={scrollRef}
          className="flex gap-4 overflow-x-auto scrollbar-hide pb-4 snap-x snap-mandatory"
        >
          {courses.map((course) => (
            <div
              key={course.id}
              className="flex-shrink-0 w-48 sm:w-56 md:w-64 snap-start"
            >
              <CourseCard
                course={course}
                onClick={() => onCourseClick(course)}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
