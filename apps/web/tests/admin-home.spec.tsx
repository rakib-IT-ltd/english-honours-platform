import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const auth = vi.hoisted(() => ({ role: 'OWNER' }));
vi.mock('../src/components/providers/AppProviders', () => ({
  useAuth: () => ({ me: { role: auth.role } }),
}));
vi.mock('../src/components/admin/AdminGate', () => ({
  AdminGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
const getWorkspace = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/adminApi', async () => {
  const real = await vi.importActual<typeof import('../src/lib/adminApi')>('../src/lib/adminApi');
  return { ...real, getWorkspace };
});

import { AdminHome } from '../src/components/admin/AdminHome';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Admin home', () => {
  it('shows the Owner only the Content Studio and Writer profiles', () => {
    auth.role = 'OWNER';
    render(<AdminHome />);
    const links = screen.getAllByRole('link').map((link) => link.textContent);
    expect(links).toEqual(['Content Studio', 'Writer profiles']);
    expect(getWorkspace).not.toHaveBeenCalled();
  });
});
