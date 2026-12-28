import { Suspense } from 'react';
import { WriterProfile } from '../../../../components/writers/WriterProfile';

export default function WriterProfilePage() {
  return (
    <Suspense fallback={null}>
      <WriterProfile />
    </Suspense>
  );
}
