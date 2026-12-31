import { useQuery } from '@tanstack/react-query';
import { Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ErrorState, Loading } from '../../components/ui';
import { getResumeById } from '../../services/candidateService';
import ResumeBuilderPage from './ResumeBuilderPage';

export default function ResumeEditPage() {
  const { resumeId } = useParams<{ resumeId: string }>();
  const [params] = useSearchParams();
  const { state } = useLocation();
  const useForm = params.get('mode') === 'form' || params.has('generation') || params.has('returnTo')
    || Boolean(state?.pendingWord);
  const resume = useQuery({
    queryKey: ['resume', resumeId],
    queryFn: () => getResumeById(resumeId!),
    enabled: Boolean(resumeId) && !useForm,
  });

  if (useForm) return <ResumeBuilderPage />;
  if (!resumeId || resume.isError) return <ErrorState />;
  if (resume.isPending) return <Loading />;
  return resume.data?.hasWordDocument
    ? <Navigate to={`/candidate/resumes/${resumeId}?edit=word`} replace />
    : <ResumeBuilderPage />;
}
