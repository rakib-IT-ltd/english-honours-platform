import { Suspense } from 'react';
import { ReviewScreen } from '../../../../components/admin/ReviewScreen';

export default function AdminReviewPage() {
  return (
    <Suspense fallback={null}>
      <ReviewScreen />
    </Suspense>
  );
}
