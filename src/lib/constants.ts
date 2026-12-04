export const ROUTES = {
  HOME: '/',
  LOGIN: '/login',
  SIGNUP: '/signup',
  CHAT: '/chat',
  CHAT_ID: '/chat/:id',
  DOCUMENTS: '/admin/documents',
  ANALYTICS: '/admin/analytics',
  SETTINGS: '/settings',
} as const;

export const CATEGORIES = [
  'Syllabus',
  'Exam Rules',
  'Circulars',
  'Notes',
  'Fee Policy',
  'Hostel Policy',
  'Placement Policy',
  'Scholarship',
  'Library',
  'General',
] as const;

export const DEPARTMENTS = [
  'All Departments',
  'Computer Science',
  'Information Technology',
  'Electronics',
  'Mechanical',
  'Civil',
  'MBA',
  'MCA',
  'BCA',
  'BCom',
] as const;

export const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export const SUGGESTED_QUESTIONS = [
  'What is the NAAC grade and NIRF ranking of Galgotias University?',
  'What is the B.Tech, BCA, and MBA fee structure at Galgotias University?',
  'What is the fee for MCA, M.Tech, B.A. LL.B., and B.Pharm?',
  'What is the 75% attendance rule and passing criteria at Galgotias University?',
  'How is the 10-point grading system and CGPA calculated?',
  'What are the latest 2026–2027 admissions updates for Galgotias University?',
  'What are the placement packages and top recruiters at Galgotias University?',
  'What are the library timings, hostel fees, and transport bus fees?',
];

export const CONFIDENCE_LABELS: Record<string, string> = {
  high: 'High Confidence',
  medium: 'Medium Confidence',
  low: 'Low Confidence',
};

export const STATUS_LABELS: Record<string, string> = {
  uploaded: 'Uploaded',
  processing: 'Processing',
  indexed: 'Indexed',
  failed: 'Failed',
};
