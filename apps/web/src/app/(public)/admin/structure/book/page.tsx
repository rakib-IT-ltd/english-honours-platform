import { Suspense } from 'react';
import { StructureBookScreen } from '../../../../../components/admin/StructureBookScreen';

export default function AdminStructureBookPage() {
  return (
    <Suspense fallback={null}>
      <StructureBookScreen />
    </Suspense>
  );
}
