import { Suspense } from 'react';
import { SuggestForm } from '../../../components/suggest/SuggestForm';

export default function SuggestPage() {
  return (
    <Suspense fallback={null}>
      <SuggestForm />
    </Suspense>
  );
}
