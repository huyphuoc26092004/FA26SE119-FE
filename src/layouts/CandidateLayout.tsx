import { DashboardLayout } from './DashboardLayout';
import { candidateNav } from '../constants/navigation';
import { AssistantChatWidget } from '../pages/candidate/assistant/AssistantChatWidget';
import { CandidateAiTasks } from './CandidateAiTasks';
import { useCandidateMotion } from './useCandidateMotion';

export default function CandidateLayout() {
  useCandidateMotion();

  return (
    <CandidateAiTasks>
      <DashboardLayout area="Candidate" nav={candidateNav} />
      <AssistantChatWidget />
    </CandidateAiTasks>
  );
}
