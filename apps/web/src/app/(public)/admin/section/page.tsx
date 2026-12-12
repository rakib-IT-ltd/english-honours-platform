import { Suspense } from 'react';
import { AdminSection } from '../../../../components/admin/AdminSection';

export default function AdminSectionPage() {
  return (
    <Suspense fallback={null}>
      <AdminSection />
    </Suspense>
  );
}
