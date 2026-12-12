import { Suspense } from 'react';
import { UnitEditor } from '../../../../components/admin/UnitEditor';

export default function AdminEditPage() {
  return (
    <Suspense fallback={null}>
      <UnitEditor />
    </Suspense>
  );
}
