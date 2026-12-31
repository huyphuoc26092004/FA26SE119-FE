import ManagerWorkSchedulePage from '../pages/admin/ManagerWorkSchedulePage';
import ConsultantWorkSchedulePage from '../pages/consultant/ConsultantWorkSchedulePage';
import ManagerLayout from '../layouts/ManagerLayout';
import ManagerPaymentsPage from '../pages/admin/ManagerPaymentsPage';
import ManagerPlansPage from '../pages/admin/ManagerPlansPage';
import ManagerSubscribersPage from '../pages/admin/ManagerSubscribersPage';
import ManagerConsultantsPage from '../pages/admin/ManagerConsultantsPage';
import ManagerCrawlReportsPage from '../pages/admin/ManagerCrawlReportsPage';
import ManagerReportsPage from '../pages/admin/ManagerReportsPage';
import OperationsReportsPage from '../pages/admin/OperationsReportsPage';
import ManagerRatingAppealsPage from '../pages/admin/ManagerRatingAppealsPage';
import StaffLayout from '../layouts/StaffLayout';
import StaffDashboardPage from '../pages/staff/StaffDashboardPage';
import StaffRatingAppealsPage from '../pages/staff/StaffRatingAppealsPage';
import StaffRatingsPage from '../pages/staff/StaffRatingsPage';
import StaffFeedbackPage from '../pages/staff/StaffFeedbackPage';
import { managerCanOpen } from '../utils/roleAccess';
import { Navigate, createBrowserRouter, Outlet, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuthStore } from '../stores/authStore';
import type { UserRole } from '../types/domain';
import PublicLayout from '../layouts/PublicLayout';
import CandidateLayout from '../layouts/CandidateLayout';
import ConsultantLayout from '../layouts/ConsultantLayout';
import AdminLayout from '../layouts/AdminLayout';
import HomePage from '../pages/public/HomePage';
import GuestTrialPage from '../pages/public/GuestTrialPage';
import {
  LoginPage,
  RegisterPage,
  ForgotPasswordPage,
  VerifyOtpPage,
  ResetPasswordPage,
} from '../pages/public/AuthPages';
import DashboardPage from '../pages/candidate/DashboardPage';
import ProfilePage from '../pages/candidate/ProfilePage';
import ResumesPage from '../pages/candidate/ResumesPage';
import ResumeTemplatePickerPage from '../pages/candidate/ResumeTemplatePickerPage';
import ResumeBuilderPage from '../pages/candidate/ResumeBuilderPage';
import AiResumeGenerationPage from '../pages/candidate/AiResumeGenerationPage';
import UploadResumePage from '../pages/candidate/UploadResumePage';
import ResumeDetailsPage from '../pages/candidate/ResumeDetailsPage';
import ResumeEditPage from '../pages/candidate/ResumeEditPage';
import ResumeAnalysisPage from '../pages/candidate/ResumeAnalysisPage';
import JobsPage from '../pages/candidate/JobsPage';
import JobDetailsPage from '../pages/candidate/JobDetailsPage';
import SkillAssessmentPage from '../pages/candidate/SkillAssessmentPage';
import SkillTestPage from '../pages/candidate/skill-assessment/SkillTestPage';
import LearningPathPage from '../pages/candidate/LearningPathPage';
import CvJobFitPage from '../pages/candidate/CvJobFitPage';
import AssistantPage from '../pages/candidate/AssistantPage';
import ApplicationAssistancePage from '../pages/candidate/ApplicationAssistancePage';
import SubscriptionPage from '../pages/candidate/SubscriptionPage';
import UsagePage from '../pages/candidate/UsagePage';
import SupportPage from '../pages/candidate/SupportPage';
import ConsultationsPage from '../pages/candidate/ConsultationsPage';
import AdminDashboardPage from '../pages/admin/AdminDashboardPage';
import UserManagementPage from '../pages/admin/UserManagementPage';
import UserDetailsPage from '../pages/admin/UserDetailsPage';
import SubscriptionQuotaManagementPage from '../pages/admin/SubscriptionQuotaManagementPage';
import ConsultationServicesPage from '../pages/admin/ConsultationServicesPage';
import ResumeTemplateManagementPage from '../pages/admin/ResumeTemplateManagementPage';
import ResumeTemplateEditorPage from '../pages/admin/ResumeTemplateEditorPage';
import JobCrawlManagementPage from '../pages/admin/JobCrawlManagementPage';
import ConsultantDashboardPage from '../pages/consultant/ConsultantDashboardPage';
import ConsultationListPage from '../pages/consultant/ConsultationListPage';
import ConsultationDetailsPage from '../pages/consultant/ConsultationDetailsPage';
import ConsultantCandidatesPage from '../pages/consultant/ConsultantCandidatesPage';
import CandidateCareerAnalysisPage from '../pages/consultant/CandidateCareerAnalysisPage';
import PlaceholderPage from '../pages/shared/PlaceholderPage';
import AccountPage from '../pages/shared/AccountPage';
import NotificationsPage from '../pages/shared/NotificationsPage';
import AiConfigPage from '../pages/admin/AiConfigPage';
import KnowledgeBasePage from '../pages/admin/KnowledgeBasePage';
import AnnouncementsPage from '../pages/admin/AnnouncementsPage';
import AdminSupportPage from '../pages/admin/AdminSupportPage';
import SystemLogsPage from '../pages/admin/SystemLogsPage';
import { NotFoundPage, UnauthorizedPage } from '../pages/errors/ErrorPages';
import { SiteFooter } from '../components/common/SiteFooter';
/** Old job match links now open the CV fit page for the same job. */
function JobMatchRedirect() {
  const { jobId } = useParams();
  return <Navigate to={`/candidate/cv-job-fit${jobId ? `?jobId=${jobId}` : ''}`} replace />;
}

/** Old skill test / learning path / assessment links open the skill assessment page; keep ?jobId=. */
function SkillAssessmentRedirect() {
  const [searchParams] = useSearchParams();
  const jobId = searchParams.get('jobId');
  return <Navigate to={`/candidate/skill-assessment${jobId ? `?jobId=${encodeURIComponent(jobId)}` : ''}`} replace />;
}

/** SePay needs a public callback URL; send the browser back to the local app in dev. */
function SePayReturnRedirect() {
  const location = useLocation();

  useEffect(() => {
    const returnPath = `/candidate/subscription${location.search}`;
    const destination = import.meta.env.DEV
      ? `http://localhost:5173${returnPath}`
      : `${window.location.origin}${returnPath}`;

    window.location.replace(destination);
  }, [location.search]);

  return null;
}

export function ProtectedRoute() { const authenticated = useAuthStore(s => s.isAuthenticated); return authenticated ? <Outlet /> : <Navigate to="/login" replace />; }
export function RoleRoute({ role }: { role: UserRole }) {
  const current = useAuthStore(s => s.role);
  const location = useLocation();
  if (current === 'MANAGER' && role === 'ADMIN' && managerCanOpen(location.pathname)) {
    return <Navigate to={location.pathname.replace(/^\/admin/, '/manager') + location.search} replace />;
  }
  return current === role ? <Outlet /> : <Navigate to="/unauthorized" replace />;
}
const placeholders = (paths: string[]) => paths.map(path => ({ path, element: <PlaceholderPage /> }));
export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/guest-trial', element: <GuestTrialPage /> },
      { path: '/trial', element: <Navigate to="/guest-trial" replace /> },
      { path: '/jobs', element: <JobsPage /> },
      { path: '/jobs/:jobId', element: <JobDetailsPage /> },
      { path: '/sepay/return', element: <SePayReturnRedirect /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/verify-otp', element: <VerifyOtpPage /> },
      { path: '/verify-email', element: <VerifyOtpPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <RoleRoute role="CANDIDATE" />,
        children: [
          // Làm bài đánh giá kỹ năng trên trang riêng, không có sidebar để tập trung.
          { path: '/candidate/skill-assessment/test/:sessionId', element: <SkillTestPage /> },
          {
            path: '/candidate',
            element: <CandidateLayout />,
            children: [
              { index: true, element: <DashboardPage /> },
              { path: 'profile', element: <ProfilePage /> },
              { path: 'profile/edit', element: <ProfilePage isEditMode={true} /> },
              { path: 'resumes', element: <ResumesPage /> },
              // CV is built by hand: pick a template, then fill the form with a live preview.
              { path: 'resumes/create', element: <ResumeTemplatePickerPage /> },
              { path: 'resumes/create/:templateId', element: <ResumeBuilderPage /> },
              { path: 'resumes/upload', element: <UploadResumePage /> },
              { path: 'resumes/ai-builder', element: <AiResumeGenerationPage /> },
              { path: 'resumes/analysis', element: <ResumeAnalysisPage /> },
              { path: 'resumes/:resumeId', element: <ResumeDetailsPage /> },
              { path: 'resumes/:resumeId/edit', element: <ResumeEditPage /> },
              { path: 'resumes/:resumeId/analysis', element: <ResumeAnalysisPage /> },
              { path: 'jobs', element: <JobsPage /> },
              { path: 'jobs/:jobId', element: <JobDetailsPage /> },
              // "Khớp nối AI" was merged into the CV fit page.
              { path: 'jobs/:jobId/match', element: <JobMatchRedirect /> },
              { path: 'jobs/:jobId/fit-analysis', element: <CvJobFitPage /> },
              { path: 'cv-job-fit', element: <CvJobFitPage /> },
              { path: 'resumes/:resumeId/job-fit', element: <CvJobFitPage /> },
              { path: 'salary-estimation', element: <SkillAssessmentRedirect /> },
              { path: 'career-intelligence', element: <SkillAssessmentRedirect /> },
              { path: 'assistant', element: <AssistantPage /> },
              { path: 'applications', element: <ApplicationAssistancePage /> },
              { path: 'application-assistance', element: <ApplicationAssistancePage /> },
              { path: 'cover-letter', element: <ApplicationAssistancePage /> },
              { path: 'subscription', element: <SubscriptionPage /> },
              { path: 'payment', element: <SubscriptionPage /> },
              { path: 'usage', element: <UsagePage /> },
              { path: 'support', element: <SupportPage /> },
              // Skill assessment by JD (no CV needed) with its learning path, on one page.
              { path: 'skill-assessment/:step?', element: <SkillAssessmentPage /> },
              { path: 'skill-test', element: <SkillAssessmentRedirect /> },
              // Learning path straight from a job's JD (no CV, no test); opened from Job discovery.
              { path: 'learning-path', element: <LearningPathPage /> },
              { path: 'assessment', element: <SkillAssessmentRedirect /> },
              { path: 'assessment/*', element: <SkillAssessmentRedirect /> },
              { path: 'skill-gap', element: <SkillAssessmentRedirect /> },
              { path: 'learning', element: <LearningPathPage /> },
              { path: 'learning/roadmap', element: <LearningPathPage /> },
              { path: 'consultations', element: <ConsultationsPage /> },
              { path: 'consultations/new', element: <ConsultationsPage /> },
              { path: 'consultations/:consultationId', element: <ConsultationsPage /> },
              { path: 'account', element: <AccountPage /> },
              { path: 'inbox', element: <NotificationsPage /> },
            ],
          },
        ],
      },
      {
        element: <RoleRoute role="CAREER_CONSULTANT" />,
        children: [
          {
            path: '/consultant',
            element: <ConsultantLayout />,
            children: [
              { index: true, element: <ConsultantDashboardPage /> },
              { path: 'consultations', element: <ConsultationListPage /> },
              { path: 'consultations/:id', element: <ConsultationDetailsPage /> },
              { path: 'work-schedule', element: <ConsultantWorkSchedulePage /> },
              { path: 'candidates', element: <ConsultantCandidatesPage /> },
              { path: 'candidates/:candidateId', element: <CandidateCareerAnalysisPage /> },
              { path: 'account', element: <AccountPage /> },
              { path: 'inbox', element: <NotificationsPage /> },
            ],
          },
        ],
      },
      {
        element: <RoleRoute role="MANAGER" />,
        children: [{ path: '/manager', element: <ManagerLayout />, children: [
          { index: true, element: <ManagerReportsPage /> },
          { path: 'subscriptions', element: <ManagerPlansPage /> },
          { path: 'subscribers', element: <ManagerSubscribersPage /> },
          { path: 'consultation-services', element: <ConsultationServicesPage /> },
          { path: 'payments', element: <ManagerPaymentsPage /> },
          { path: 'templates', element: <ResumeTemplateManagementPage /> },
          { path: 'templates/new', element: <ResumeTemplateEditorPage /> },
          { path: 'templates/:id/edit', element: <ResumeTemplateEditorPage /> },
          { path: 'jobs', element: <JobCrawlManagementPage /> },
          { path: 'vector', element: <KnowledgeBasePage /> },
          { path: 'consultants', element: <ManagerConsultantsPage /> },
          { path: 'rating-appeals', element: <ManagerRatingAppealsPage /> },
          { path: 'work-schedule', element: <ManagerWorkSchedulePage /> },
          { path: 'crawl-reports', element: <ManagerCrawlReportsPage /> },
          { path: 'notifications', element: <AnnouncementsPage /> },
          { path: 'feedback', element: <OperationsReportsPage mode="feedback" /> },
          { path: 'support', element: <AdminSupportPage /> },
          { path: 'analytics', element: <ManagerReportsPage analytics /> },
          { path: 'account', element: <AccountPage /> },
          { path: 'inbox', element: <NotificationsPage /> },
        ] }],
      },
      {
        element: <RoleRoute role="STAFF" />,
        children: [{ path: '/staff', element: <StaffLayout />, children: [
          { index: true, element: <StaffDashboardPage /> },
          { path: 'jobs', element: <JobCrawlManagementPage staff /> },
          { path: 'courses', element: <KnowledgeBasePage staff /> },
          { path: 'templates', element: <ResumeTemplateManagementPage /> },
          { path: 'templates/new', element: <ResumeTemplateEditorPage /> },
          { path: 'templates/:id/edit', element: <ResumeTemplateEditorPage /> },
          { path: 'rating-appeals', element: <StaffRatingAppealsPage /> },
          { path: 'ratings', element: <StaffRatingsPage /> },
          { path: 'consultants', element: <Navigate to="/staff/ratings" replace /> },
          { path: 'feedback', element: <StaffFeedbackPage /> },
          { path: 'account', element: <AccountPage /> },
          { path: 'inbox', element: <NotificationsPage /> },
        ] }],
      },
      {
        element: <RoleRoute role="ADMIN" />,
        children: [
          {
            path: '/admin',
            element: <AdminLayout />,
            children: [
              { index: true, element: <AdminDashboardPage /> },
              { path: 'work-schedule', element: <ManagerWorkSchedulePage /> },
              { path: 'users', element: <UserManagementPage /> },
              { path: 'users/:id', element: <UserDetailsPage /> },
              { path: 'subscriptions', element: <SubscriptionQuotaManagementPage /> },
              { path: 'consultation-services', element: <ConsultationServicesPage /> },
              { path: 'payments', element: <ManagerPaymentsPage /> },
              { path: 'templates', element: <ResumeTemplateManagementPage /> },
              { path: 'templates/new', element: <ResumeTemplateEditorPage /> },
              { path: 'templates/:id/edit', element: <ResumeTemplateEditorPage /> },
              { path: 'resume-templates', element: <Navigate to="/admin/templates" replace /> },
              { path: 'jobs', element: <JobCrawlManagementPage /> },
              { path: 'ai', element: <AiConfigPage /> },
              { path: 'ai/prompts', element: <AiConfigPage /> },
              { path: 'vector', element: <KnowledgeBasePage /> },
              { path: 'logs', element: <SystemLogsPage /> },
              { path: 'audit', element: <SystemLogsPage /> },
              { path: 'notifications', element: <AnnouncementsPage /> },
              { path: 'support', element: <AdminSupportPage /> },
              { path: 'account', element: <AccountPage /> },
              { path: 'inbox', element: <NotificationsPage /> },
              // BE chưa có API cho các màn này (xem tài liệu API BE cần bổ sung).
              { path: 'feedback', element: <OperationsReportsPage mode="feedback" /> },
              { path: 'analytics', element: <OperationsReportsPage mode="analytics" /> },
              ...placeholders(['ai/embeddings']),
            ],
          },
        ],
      },
    ],
  },
  {
    element: <><Outlet /><SiteFooter /></>,
    children: [
      { path: '/unauthorized', element: <UnauthorizedPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
