import { createContext, useContext } from 'react';
export const LearningContext = createContext(null);
export const useLearning = () => useContext(LearningContext);
export const levels = ['Beginner', 'Intermediate', 'Advanced', 'Professional'];
export const domains = [
  'School Education',
  'Science',
  'Mathematics',
  'Computer Science / IT',
  'Engineering',
  'Medical / Healthcare',
  'Law',
  'Business / Commerce',
  'Management',
  'Finance / Accounting',
  'Government Exams',
  'Competitive Exams',
  'Design / Creative Arts',
  'Languages',
  'Humanities / Social Sciences',
  'Vocational / Professional Skills',
];
export const goals = [
  'Understand subjects deeply',
  'Prepare for examinations',
  'Develop practical skills',
  'Prepare for a professional career',
  'Practise real-world situations',
  'Improve problem-solving',
  'Improve communication',
  'Prepare for interviews',
  'Learn a new skill',
];
export function detailLabel(domain) {
  return /law/i.test(domain)
    ? 'Course, year or legal area'
    : /medical|health/i.test(domain)
      ? 'Course, year or speciality'
      : /engineering/i.test(domain)
        ? 'Branch and semester'
        : /exam/i.test(domain)
          ? 'Exam name'
          : /computer|software/i.test(domain)
            ? 'Technologies or skills'
            : /business/i.test(domain)
              ? 'Business area'
              : 'Topics or preparation details';
}
