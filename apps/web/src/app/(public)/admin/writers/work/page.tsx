import { Suspense } from 'react';
import { WorkEditor } from '../../../../../components/admin/WorkEditor';

export default function AdminWriterWorkPage() {
  return (
    <Suspense fallback={null}>
      <WorkEditor />
    </Suspense>
  );
}
