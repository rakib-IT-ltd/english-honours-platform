import { Suspense } from 'react';
import { WriterEditor } from '../../../../../components/admin/WriterEditor';

export default function AdminWriterEditPage() {
  return (
    <Suspense fallback={null}>
      <WriterEditor />
    </Suspense>
  );
}
