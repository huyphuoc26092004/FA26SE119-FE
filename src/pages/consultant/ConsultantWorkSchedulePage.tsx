import WorkShiftPanel from '../../components/consultation/WorkShiftPanel';
import { PageIntro } from '../../components/consultation/ConsultantKit';

export default function ConsultantWorkSchedulePage() {
  return (
    <main className="w-full max-w-[min(100%,84rem)] space-y-[clamp(2.5rem,5vw,3.5rem)] pb-16 pt-2">
      <PageIntro
        section="Cố vấn viên"
        page="Ca làm việc"
        title="Ca làm việc của tôi."
        accent="Do Manager phân công."
        intro="Xem ca làm việc và giờ nghỉ trưa trong từng tháng. Ứng viên chỉ đặt được lịch tư vấn trong các ca này. Nếu cần điều chỉnh ca, vui lòng liên hệ Manager."
      />
      <WorkShiftPanel readOnly />
    </main>
  );
}
