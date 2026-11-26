export type CampusView =
  | 'dashboard'
  | 'chat'
  | 'tools'
  | 'quiz'
  | 'timer'
  | 'library';

export type StudyToolMode =
  | 'explain-zero'
  | 'summary'
  | 'important-topics'
  | 'vtu-answer'
  | 'code-explainer'
  | 'quick-revision';

export type AiRequestMode = 'chat' | StudyToolMode;

export type AnswerFormat =
  | 'Simple English'
  | 'Hindi'
  | 'Hinglish'
  | 'Detailed Explanation'
  | 'Exam-Oriented Answer'
  | 'Quick Revision';

export type ExamMarks = 2 | 5 | 7 | 10;

export type QuizCount = 5 | 10 | 20;

export type QuizDifficulty = 'Foundational' | 'VTU Exam Standard' | 'Placement & GATE';

export interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  mode: AiRequestMode;
  format: AnswerFormat;
  marks?: ExamMarks;
  timestamp: number;
  isStreaming?: boolean;
  error?: string;
  errorCode?: string;
  retryable?: boolean;
  retryAfterSeconds?: number;
  quotaReason?: string;
  failedPrompt?: string;
}

export interface QuizQuestion {
  id: number;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface GeneratedQuiz {
  id: string;
  topic: string;
  count: QuizCount;
  difficulty: QuizDifficulty;
  format: AnswerFormat;
  questions: QuizQuestion[];
  createdAt: number;
}

export interface BookmarkItem {
  id: string;
  title: string;
  subjectCode: string;
  category: string;
  format: AnswerFormat;
  content: string;
  createdAt: number;
}

export interface StudyGoal {
  id: string;
  title: string;
  subjectCode: string;
  targetDate: string;
  completed: boolean;
  createdAt: number;
}

export interface RecentMaterial {
  id: string;
  title: string;
  subjectCode: string;
  semester: string;
  branch: 'CSE' | 'AI & ML';
  viewedAt: number;
}

export interface SubjectModule {
  id: string;
  moduleNumber: number;
  title: string;
  topics: string[];
  vtuFocus: string;
  sampleQuestion: string;
  estimatedMinutes: number;
}

export interface CampusSubject {
  code: string;
  title: string;
  semester: string;
  branch: 'CSE' | 'AI & ML';
  credits: number;
  overview: string;
  modules: SubjectModule[];
}

export type Weekday = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export interface StudyReminder {
  id: string;
  subjectCode: string;
  subjectTitle: string;
  days: Weekday[];
  time: string; // "HH:MM" 24-hour
  durationMinutes: number;
  enabled: boolean;
  snoozedUntil?: number;
  lastTriggeredKey?: string;
  completedCount: number;
  missedCount: number;
  createdAt: number;
}

export interface StudySessionLog {
  id: string;
  subjectCode: string;
  durationMinutes: number;
  status: 'completed' | 'missed';
  note?: string;
  timestamp: number;
}

export interface QuizScoreRecord {
  topic: string;
  score: number;
  total: number;
  percentage: number;
  timestamp: number;
}

export interface SubjectActivity {
  subjectCode: string;
  totalStudyMinutes: number;
  sessionsCompleted: number;
  importantQuestionsPracticed: number;
  revisionCount: number;
  quizScores: QuizScoreRecord[];
}

export type ReadinessCategory =
  | 'Not enough data yet'
  | 'Needs Improvement'
  | 'Developing'
  | 'Almost Ready'
  | 'Well Prepared';

export interface StudentAchiever {
  id: string;
  displayName: string;
  photoUrl?: string;
  branch: string;
  semester: string;
  examPeriod: string;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  resultStatus: 'Passed';
  story?: string;
  consentGiven: boolean;
  verificationStatus: 'pending' | 'verified';
  submittedAt: number;
  verifiedAt?: number;
}

export interface CampusLocalState {
  version: 1;
  theme: 'dark' | 'light';
  bookmarks: BookmarkItem[];
  goals: StudyGoal[];
  completedTaskIds: string[];
  recentMaterials: RecentMaterial[];
  reminders: StudyReminder[];
  sessionLogs: StudySessionLog[];
  subjectActivity: Record<string, SubjectActivity>;
  submittedAchieverIds: string[];
}

export interface ApiHealthStatus {
  ok: boolean;
  provider?: string;
  aiConfigured?: boolean;
  geminiConfigured: boolean;
  model: string;
}
