import { Suspense } from 'react';
import { StudioScreen } from '../../../../components/admin/StudioScreen';

export default function AdminStudioPage() {
  return (
    <Suspense fallback={null}>
      <StudioScreen />
    </Suspense>
  );
}
