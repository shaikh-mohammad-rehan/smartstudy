import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  KeyRound,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import { StudentAchiever } from '../types/campus';

interface StudentAchieversSectionProps {
  submittedAchieverIds: string[];
  onRecordSubmittedId: (id: string) => void;
}

interface PendingSubmissionPreview {
  id: string;
  displayName: string;
  branch: string;
  semester: string;
  examPeriod: string;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  resultStatus: 'Passed';
  verificationStatus: 'pending' | 'verified';
  submittedAt: number;
}

interface AdminConfigStatus {
  hasEnvPasscode: boolean;
  isClaimed: boolean;
}

const BRANCH_OPTIONS = ['CSE', 'AI & ML', 'ISE', 'CSE (DS)', 'ECE', 'AIML'];
const SEMESTER_OPTIONS = [
  'Sem 1',
  'Sem 2',
  'Sem 3',
  'Sem 4',
  'Sem 5',
  'Sem 6',
  'Sem 7',
  'Sem 8',
];

function AvatarCircle({
  name,
  photoUrl,
}: {
  name: string;
  photoUrl?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  if (photoUrl && !imgFailed) {
    return (
      <img
        src={photoUrl}
        alt={name}
        onError={() => setImgFailed(true)}
        className="h-11 w-11 rounded-full border border-slate-200 object-cover dark:border-slate-700 shrink-0"
      />
    );
  }

  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-sky-500/30 bg-sky-500/10 font-mono text-sm font-semibold text-sky-700 dark:text-sky-300">
      {initials || 'VT'}
    </div>
  );
}

export function StudentAchieversSection({
  submittedAchieverIds,
  onRecordSubmittedId,
}: StudentAchieversSectionProps) {
  const [verifiedAchievers, setVerifiedAchievers] = useState<StudentAchiever[]>([]);
  const [myPending, setMyPending] = useState<PendingSubmissionPreview[]>([]);
  const [adminStatus, setAdminStatus] = useState<AdminConfigStatus>({
    hasEnvPasscode: false,
    isClaimed: false,
  });
  const [isLoading, setIsLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [semesterFilter, setSemesterFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'percentage' | 'marks'>('percentage');

  // Submit Modal State
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [branch, setBranch] = useState('CSE');
  const [semester, setSemester] = useState('Sem 4');
  const [examPeriod, setExamPeriod] = useState('Dec 2025 / Jan 2026');
  const [marksObtained, setMarksObtained] = useState('');
  const [maxMarks, setMaxMarks] = useState('800');
  const [story, setStory] = useState('');
  const [consentGiven, setConsentGiven] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Admin Review Modal State (Bearer token stored strictly in React memory)
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminPasscode, setAdminPasscode] = useState('');
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminEntries, setAdminEntries] = useState<StudentAchiever[]>([]);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminBusy, setAdminBusy] = useState(false);

  const fetchAchievers = useCallback(async () => {
    setIsLoading(true);
    try {
      const qs =
        submittedAchieverIds.length > 0
          ? `?submittedIds=${encodeURIComponent(submittedAchieverIds.join(','))}`
          : '';
      const res = await fetch(`/api/achievers${qs}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        verified?: StudentAchiever[];
        myPending?: PendingSubmissionPreview[];
        adminStatus?: AdminConfigStatus;
      };
      setVerifiedAchievers(Array.isArray(data.verified) ? data.verified : []);
      setMyPending(Array.isArray(data.myPending) ? data.myPending : []);
      if (data.adminStatus) {
        setAdminStatus(data.adminStatus);
      }
    } catch {
      // Keep graceful state on transient load failure
    } finally {
      setIsLoading(false);
    }
  }, [submittedAchieverIds]);

  useEffect(() => {
    void fetchAchievers();
  }, [fetchAchievers]);

  const topAchievers = useMemo(() => {
    return [...verifiedAchievers]
      .sort((a, b) =>
        b.percentage !== a.percentage
          ? b.percentage - a.percentage
          : b.marksObtained - a.marksObtained,
      )
      .slice(0, 3);
  }, [verifiedAchievers]);

  const filteredAchievers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...verifiedAchievers]
      .filter((a) => {
        if (branchFilter !== 'ALL' && a.branch !== branchFilter) return false;
        if (semesterFilter !== 'ALL' && a.semester !== semesterFilter) return false;
        if (!q) return true;
        return (
          a.displayName.toLowerCase().includes(q) ||
          a.branch.toLowerCase().includes(q) ||
          a.semester.toLowerCase().includes(q) ||
          a.examPeriod.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'marks') {
          return b.marksObtained - a.marksObtained;
        }
        return b.percentage !== a.percentage
          ? b.percentage - a.percentage
          : b.marksObtained - a.marksObtained;
      });
  }, [branchFilter, searchQuery, semesterFilter, sortBy, verifiedAchievers]);

  const previewPercentage = useMemo(() => {
    const obt = Number(marksObtained);
    const max = Number(maxMarks);
    if (!Number.isFinite(obt) || !Number.isFinite(max) || obt <= 0 || max <= 0 || obt > max) {
      return null;
    }
    return Math.round((obt / max) * 10000) / 100;
  }, [marksObtained, maxMarks]);

  const handleSubmitAchiever = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/achievers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName,
          photoUrl: photoUrl.trim() || undefined,
          branch,
          semester,
          examPeriod,
          marksObtained: Number(marksObtained),
          maxMarks: Number(maxMarks),
          story: story.trim() || undefined,
          consentGiven,
        }),
      });
      const data = (await res.json()) as {
        achiever?: StudentAchiever;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.achiever) {
        setSubmitError(data.error || 'Could not submit your result.');
        return;
      }

      onRecordSubmittedId(data.achiever.id);
      setSubmitSuccess(
        data.message ||
          'Submitted! Your profile is marked Pending Verification until approved by an admin.',
      );
      setDisplayName('');
      setPhotoUrl('');
      setMarksObtained('');
      setStory('');
      setConsentGiven(false);
    } catch {
      setSubmitError('Network error while submitting result.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const fetchAdminList = async (token: string) => {
    const res = await fetch('/api/achievers/admin/all', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      setAdminToken(null);
      setAdminError('Session expired. Enter admin passcode again.');
      return;
    }
    const data = (await res.json()) as { achievers?: StudentAchiever[] };
    setAdminEntries(Array.isArray(data.achievers) ? data.achievers : []);
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    setAdminBusy(true);
    try {
      const res = await fetch('/api/achievers/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: adminPasscode }),
      });
      const data = (await res.json()) as {
        token?: string;
        error?: string;
        adminStatus?: AdminConfigStatus;
      };
      if (!res.ok || !data.token) {
        setAdminError(data.error || 'Invalid passcode.');
        return;
      }
      setAdminToken(data.token);
      setAdminPasscode('');
      if (data.adminStatus) setAdminStatus(data.adminStatus);
      await fetchAdminList(data.token);
    } catch {
      setAdminError('Unable to reach admin verification endpoint.');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleVerifyToggle = async (
    id: string,
    nextStatus: 'verified' | 'pending',
  ) => {
    if (!adminToken) return;
    setAdminBusy(true);
    try {
      const res = await fetch(`/api/achievers/${encodeURIComponent(id)}/verify`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        await Promise.all([fetchAdminList(adminToken), fetchAchievers()]);
      }
    } finally {
      setAdminBusy(false);
    }
  };

  const handleDeleteEntry = async (id: string) => {
    if (!adminToken) return;
    setAdminBusy(true);
    try {
      const res = await fetch(`/api/achievers/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        await Promise.all([fetchAdminList(adminToken), fetchAchievers()]);
      }
    } finally {
      setAdminBusy(false);
    }
  };

  return (
    <section
      id="student-achievers"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#121824]"
    >
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-sky-500" />
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Student Achievers
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Verified VTU students who passed their examinations after studying with CAMPUSNEX—displayed only with explicit consent and admin review.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSubmitError(null);
              setSubmitSuccess(null);
              setShowSubmitModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Submit Your VTU Result</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAdminError(null);
              setShowAdminModal(true);
              if (adminToken) {
                void fetchAdminList(adminToken);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-sky-500" />
            <span>Admin Review</span>
          </button>
        </div>
      </div>

      {/* Submitter's Pending Verification Entries */}
      {myPending.length > 0 && (
        <div className="mt-4 space-y-2">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Your Submitted Entries (Awaiting Admin Verification)
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {myPending.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {item.displayName}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    <span>{item.branch}</span>
                    <span className="mx-1.5">·</span>
                    <span>{item.semester}</span>
                    <span className="mx-1.5">·</span>
                    <span className="font-mono tabular-nums">
                      {item.marksObtained}/{item.maxMarks} ({item.percentage}%)
                    </span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap shrink-0">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Pending Verification</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Filter Controls */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
        <div className="relative sm:col-span-5">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by branch, semester, or student name..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
          />
        </div>

        <div className="sm:col-span-2">
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            aria-label="Filter achievers by branch"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-200"
          >
            <option value="ALL">All Branches</option>
            {BRANCH_OPTIONS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <select
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            aria-label="Filter achievers by semester"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-200"
          >
            <option value="ALL">All Semesters</option>
            {SEMESTER_OPTIONS.map((sem) => (
              <option key={sem} value={sem}>
                {sem}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3">
          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value === 'marks' ? 'marks' : 'percentage')
            }
            aria-label="Sort achievers"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-200"
          >
            <option value="percentage">Sort: Highest Percentage</option>
            <option value="marks">Sort: Highest Marks</option>
          </select>
        </div>
      </div>

      {/* Main Verified Content or Authentic Empty State */}
      {isLoading ? (
        <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-400">
          Loading verified student achievers...
        </div>
      ) : verifiedAchievers.length === 0 ? (
        <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-10 text-center dark:border-slate-800 dark:bg-[#0B0F17]">
          <Award className="h-8 w-8 text-sky-500" />
          <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
            Be one of our first CAMPUSNEX achievers!
          </h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            No verified VTU student results have been published yet. Submit your verified exam score with display consent to inspire fellow engineering students.
          </p>
          <button
            type="button"
            onClick={() => setShowSubmitModal(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-sky-500"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Submit Your VTU Result</span>
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          {/* Top Achievers Spotlight */}
          {topAchievers.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Trophy className="h-3.5 w-3.5 text-amber-500" />
                <span>Top Achievers</span>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {topAchievers.map((ach, idx) => (
                  <div
                    key={ach.id}
                    className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-4 dark:bg-sky-500/10"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarCircle name={ach.displayName} photoUrl={ach.photoUrl} />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {ach.displayName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {ach.branch} · {ach.semester}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400 shrink-0">
                        #{idx + 1}
                      </span>
                    </div>

                    <div className="mt-3 flex items-baseline justify-between border-t border-sky-500/20 pt-2.5 text-xs">
                      <span className="font-mono font-bold text-lg text-sky-600 tabular-nums dark:text-sky-400">
                        {ach.percentage}%
                      </span>
                      <span className="font-mono text-slate-700 tabular-nums dark:text-slate-300">
                        {ach.marksObtained} / {ach.maxMarks} marks
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Filtered Achievers Cards */}
          {filteredAchievers.length === 0 ? (
            <div className="rounded-lg border border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              No verified achievers match your current branch or semester filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredAchievers.map((ach) => (
                <article
                  key={ach.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#0B0F17]"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarCircle name={ach.displayName} photoUrl={ach.photoUrl} />
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {ach.displayName}
                          </h3>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {ach.branch} · {ach.semester} · {ach.examPeriod}
                          </div>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{ach.resultStatus}</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200/80 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-[#121824]">
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Total Marks
                        </div>
                        <div className="font-mono font-semibold text-slate-900 tabular-nums dark:text-white">
                          {ach.marksObtained} / {ach.maxMarks}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Percentage
                        </div>
                        <div className="font-mono font-semibold text-sky-600 tabular-nums dark:text-sky-400">
                          {ach.percentage}%
                        </div>
                      </div>
                    </div>

                    {ach.story && (
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        &ldquo;{ach.story}&rdquo;
                      </p>
                    )}
                  </div>

                  <div className="mt-3 flex items-center gap-1.5 border-t border-slate-200 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <UserCheck className="h-3.5 w-3.5 text-sky-500" />
                    <span>Admin Verified · Public Consent Given</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Submit VTU Result Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#121824]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Submit Your Verified VTU Result
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Submissions enter Pending Verification until reviewed by an admin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                aria-label="Close submission modal"
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitAchiever} className="mt-4 space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Student Name or Approved Display Name *
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                  minLength={2}
                  maxLength={80}
                  placeholder="e.g. Ananya R. or Ananya (CSE)"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Branch *
                  </label>
                  <select
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                  >
                    {BRANCH_OPTIONS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Semester *
                  </label>
                  <select
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                  >
                    {SEMESTER_OPTIONS.map((sem) => (
                      <option key={sem} value={sem}>
                        {sem}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Exam Sem / Year *
                  </label>
                  <input
                    type="text"
                    value={examPeriod}
                    onChange={(e) => setExamPeriod(e.target.value)}
                    required
                    placeholder="Dec 2025 / Jan 2026"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Marks Obtained *
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="any"
                    value={marksObtained}
                    onChange={(e) => setMarksObtained(e.target.value)}
                    required
                    placeholder="e.g. 672"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Maximum Marks *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    step="any"
                    value={maxMarks}
                    onChange={(e) => setMaxMarks(e.target.value)}
                    required
                    placeholder="800"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                  />
                </div>

                <div className="space-y-1">
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Calculated %
                  </span>
                  <div className="flex h-[38px] items-center rounded-lg border border-slate-200 bg-slate-100 px-3 font-mono text-sm font-semibold text-sky-600 tabular-nums dark:border-slate-800 dark:bg-[#0B0F17] dark:text-sky-400">
                    {previewPercentage !== null ? `${previewPercentage}%` : '—'}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Profile Photo URL (Optional)
                </label>
                <input
                  type="url"
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  placeholder="https://example.com/photo.jpg"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Short Student Success Story (Optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={story}
                  onChange={(e) => setStory(e.target.value)}
                  placeholder="Share how CAMPUSNEX helped you prepare for your VTU exams..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={consentGiven}
                  onChange={(e) => setConsentGiven(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
                <span>
                  I confirm these VTU examination marks are authentic and give explicit consent for CAMPUSNEX to display my display name, optional photo, marks, and story publicly once verified by an admin.
                </span>
              </label>

              {submitError && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-700 dark:text-red-300">
                  {submitError}
                </div>
              )}

              {submitSuccess && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                  {submitSuccess}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !consentGiven}
                  className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSubmitting ? 'Submitting...' : 'Submit Result'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Verification Modal */}
      {showAdminModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#121824]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-sky-500" />
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Student Achievers Admin Verification
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Approve authentic VTU student results before publishing publicly.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAdminModal(false)}
                aria-label="Close admin modal"
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!adminToken ? (
              <form onSubmit={handleAdminLogin} className="mt-5 space-y-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-300">
                  {adminStatus.hasEnvPasscode || adminStatus.isClaimed
                    ? 'Enter your configured admin passcode to review, verify, or remove student achiever submissions.'
                    : 'No ADMIN_PASSCODE is set in server secrets yet. Enter a new admin passcode (4+ characters) to claim verification access for this workspace.'}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Admin Passcode
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="password"
                      value={adminPasscode}
                      onChange={(e) => setAdminPasscode(e.target.value)}
                      required
                      minLength={4}
                      placeholder="Enter admin passcode..."
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                    />
                  </div>
                </div>

                {adminError && (
                  <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-700 dark:text-red-300">
                    {adminError}
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAdminModal(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={adminBusy}
                    className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-50"
                  >
                    {adminBusy
                      ? 'Verifying...'
                      : adminStatus.hasEnvPasscode || adminStatus.isClaimed
                        ? 'Unlock Review Panel'
                        : 'Set Passcode & Unlock'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums">
                    {adminEntries.length} total submission(s)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAdminToken(null);
                      setAdminEntries([]);
                    }}
                    className="text-xs font-medium text-slate-600 hover:underline dark:text-slate-300"
                  >
                    Lock Admin Panel
                  </button>
                </div>

                {adminEntries.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    No student submissions waiting for review yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {adminEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-[#0B0F17]"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white">
                              {entry.displayName}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-semibold ${
                                entry.verificationStatus === 'verified'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {entry.verificationStatus === 'verified' ? (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>Verified</span>
                                </>
                              ) : (
                                <>
                                  <Clock className="h-3.5 w-3.5" />
                                  <span>Pending</span>
                                </>
                              )}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-400">
                            {entry.branch} · {entry.semester} · {entry.examPeriod} ·{' '}
                            <span className="font-mono tabular-nums">
                              {entry.marksObtained}/{entry.maxMarks} ({entry.percentage}%)
                            </span>
                          </div>
                          {entry.story && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              &ldquo;{entry.story}&rdquo;
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {entry.verificationStatus === 'pending' ? (
                            <button
                              type="button"
                              disabled={adminBusy}
                              onClick={() =>
                                void handleVerifyToggle(entry.id, 'verified')
                              }
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Approve &amp; Verify</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={adminBusy}
                              onClick={() =>
                                void handleVerifyToggle(entry.id, 'pending')
                              }
                              className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              Move to Pending
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={adminBusy}
                            onClick={() => void handleDeleteEntry(entry.id)}
                            aria-label="Delete submission"
                            className="rounded-md border border-red-500/30 p-1.5 text-red-600 hover:bg-red-500/10 disabled:opacity-50 dark:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
