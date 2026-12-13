import { Suspense, lazy } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";

const Home = lazy(() => import("./pages/Home"));
const Admin = lazy(() => import("./pages/Admin"));
const ContentIndex = lazy(() => import("./pages/ContentPages").then(module => ({ default: module.ContentIndex })));
const ContentDetail = lazy(() => import("./pages/ContentPages").then(module => ({ default: module.ContentDetail })));
const SearchPage = lazy(() => import("./pages/ContentPages").then(module => ({ default: module.SearchPage })));
const StaticPage = lazy(() => import("./pages/ContentPages").then(module => ({ default: module.StaticPage })));
const ContactPage = lazy(() => import("./pages/ContentPages").then(module => ({ default: module.ContactPage })));
const StudentDashboard = lazy(() => import("./pages/Student").then(module => ({ default: module.StudentDashboard })));
const StudentCoursePage = lazy(() => import("./pages/Student").then(module => ({ default: module.StudentCoursePage })));
const StudentCertificatesPage = lazy(() => import("./pages/StudentCertificates"));
const CertificateVerificationPage = lazy(() => import("./pages/CertificateVerification"));
const StudentExam = lazy(() => import("./pages/StudentExam"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const BooksPage = lazy(() => import("./pages/CommunityPages").then(module => ({ default: module.BooksPage })));
const ReviewsPage = lazy(() => import("./pages/CommunityPages").then(module => ({ default: module.ReviewsPage })));
const ReviewDetailPage = lazy(() => import("./pages/CommunityPages").then(module => ({ default: module.ReviewDetailPage })));
const QuestionsPage = lazy(() => import("./pages/CommunityPages").then(module => ({ default: module.QuestionsPage })));
const InteractiveStudyPage = lazy(() => import("./pages/CommunityPages").then(module => ({ default: module.InteractiveStudyPage })));
const ProgramOverviewPage = lazy(() => import("./pages/CommunityPages").then(module => ({ default: module.ProgramOverviewPage })));
const AdminStudents = lazy(() => import("./pages/AdminStudents"));
const AdminAssignments = lazy(() => import("./pages/AdminAssignments"));
const AdminLinks = lazy(() => import("./pages/AdminLinks"));
const AdminMessages = lazy(() => import("./pages/AdminMessages"));
const AdminExams = lazy(() => import("./pages/AdminExams"));
const AdminCourseAnalytics = lazy(() => import("./pages/AdminCourseAnalytics"));
const AdminStages = lazy(() => import("./pages/AdminStages"));

const loading = <div dir="rtl" className="grid min-h-screen place-items-center bg-[#faf8f3] text-[#1d6b5c] dark:bg-[#0e211e]"><div className="h-10 w-10 animate-spin rounded-full border-4 border-[#d1ad68] border-t-[#1d6b5c]"/></div>;
function Router() {
  return <Suspense fallback={loading}><Switch>
    <Route path="/" component={Home}/>
    <Route path="/lectures" component={() => <ContentIndex kind="lectures"/>}/>
    <Route path="/courses" component={() => <ContentIndex kind="courses"/>}/>
    <Route path="/series" component={() => <ContentIndex kind="series"/>}/>
    <Route path="/articles" component={() => <ContentIndex kind="articles"/>}/>
    <Route path="/lectures/:slug">{params => <ContentDetail kind="lectures" slug={params.slug}/>}</Route>
    <Route path="/courses/:slug">{params => <ContentDetail kind="courses" slug={params.slug}/>}</Route>
    <Route path="/series/:slug">{params => <ContentDetail kind="series" slug={params.slug}/>}</Route>
    <Route path="/articles/:slug">{params => <ContentDetail kind="articles" slug={params.slug}/>}</Route>
    <Route path="/search" component={SearchPage}/>
    <Route path="/account" component={AuthPage}/>
    <Route path="/books" component={BooksPage}/>
    <Route path="/reviews/:id">{params => <ReviewDetailPage id={params.id}/>}</Route>
    <Route path="/reviews" component={ReviewsPage}/>
    <Route path="/questions" component={QuestionsPage}/>
    <Route path="/study" component={InteractiveStudyPage}/>
    <Route path="/programs" component={ProgramOverviewPage}/>
    <Route path="/learn" component={StudentDashboard}/>
    <Route path="/learn/certificates" component={StudentCertificatesPage}/>
    <Route path="/verify-certificate/:token" component={CertificateVerificationPage}/>
    <Route path="/learn/courses/:courseId/exams/:examId">{params => <StudentExam courseId={Number(params.courseId)} examId={Number(params.examId)}/>}</Route>
    <Route path="/learn/courses/:id">{params => <StudentCoursePage courseId={Number(params.id)}/>}</Route>
    <Route path="/about" component={() => <StaticPage slug="about"/>}/>
    <Route path="/privacy" component={() => <StaticPage slug="privacy"/>}/>
    <Route path="/terms" component={() => <StaticPage slug="terms"/>}/>
    <Route path="/contact" component={ContactPage}/>
    <Route path="/admin/students" component={AdminStudents}/>
    <Route path="/admin/assignments" component={AdminAssignments}/>
    <Route path="/admin/links" component={AdminLinks}/>
    <Route path="/admin/messages" component={AdminMessages}/>
    <Route path="/admin/exams" component={AdminExams}/>
    <Route path="/admin/course-analytics" component={AdminCourseAnalytics}/>
    <Route path="/admin/stages" component={AdminStages}/>
    <Route path="/admin" component={Admin}/>
    <Route path="/admin/:section" component={Admin}/>
    <Route component={NotFound}/>
  </Switch></Suspense>;
}

export default function App() { return <ErrorBoundary><ThemeProvider defaultTheme="light" switchable><TooltipProvider><Toaster richColors position="top-center"/><Router/></TooltipProvider></ThemeProvider></ErrorBoundary>; }
