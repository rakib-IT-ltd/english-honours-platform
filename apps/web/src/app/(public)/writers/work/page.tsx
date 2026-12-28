import { Suspense } from 'react';
import { WriterWork } from '../../../../components/writers/WriterWork';

export default function WriterWorkPage() {
  return (
    <Suspense fallback={null}>
      <WriterWork />
    </Suspense>
  );
}
