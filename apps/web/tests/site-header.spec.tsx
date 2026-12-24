import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { AppProviders } from '../src/components/providers/AppProviders';
import { SiteHeader } from '../src/components/layout/SiteHeader';

afterEach(cleanup);

describe('the site header', () => {
  it('has a clear "Suggest an improvement" button right after Contact', () => {
    render(
      <AppProviders>
        <SiteHeader />
      </AppProviders>,
    );
    const nav = screen.getByRole('navigation', { name: 'Site' });
    const links = Array.from(nav.querySelectorAll('a'));
    const contact = links.findIndex((a) => a.getAttribute('href') === '/#contact');
    const suggest = links.findIndex((a) => a.getAttribute('href') === '/suggest');
    expect(contact).toBeGreaterThan(-1);
    expect(suggest).toBe(contact + 1);
    expect(links[suggest]?.className).toContain('nav-suggest');
    expect(links[suggest]?.textContent).toBe('Suggest an improvement');
  });
});
