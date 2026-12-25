import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { AppProviders } from '../src/components/providers/AppProviders';
import { PageShell } from '../src/components/layout/PageShell';
import { BackLink } from '../src/components/ui/BackLink';

afterEach(cleanup);

describe('the back button', () => {
  it('is a link with an arrow and its label', () => {
    render(<BackLink href="/somewhere">Go back</BackLink>);
    const link = screen.getByRole('link', { name: 'Go back' });
    expect(link.getAttribute('href')).toBe('/somewhere');
    expect(link.className).toContain('back-button');
    expect(link.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  });

  it('appears under the site header on a page that has a parent, and only then', () => {
    const withBack = render(
      <AppProviders>
        <PageShell back={{ href: '/', label: 'Back to home' }}>
          <main>Inner page</main>
        </PageShell>
      </AppProviders>,
    );
    expect(screen.getByRole('link', { name: 'Back to home' }).getAttribute('href')).toBe('/');
    withBack.unmount();
    render(
      <AppProviders>
        <PageShell>
          <main>Home page</main>
        </PageShell>
      </AppProviders>,
    );
    expect(screen.queryByRole('link', { name: 'Back to home' })).toBeNull();
  });
});
