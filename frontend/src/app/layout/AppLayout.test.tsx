import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, Link, Navigate, RouterProvider } from 'react-router';
import { ThemeWrapper } from '@/shared/testing/ThemeWrapper';
import { AppLayout, type LayoutOptions } from './AppLayout';

function Page({ heading }: { heading?: string }) {
  return (
    <>
      {heading && <h1>{heading}</h1>}
      <Link to="/explore">To Explore</Link>
      <Link to="/search">To Search</Link>
      <Link to="/my-library/shared">To shared</Link>
    </>
  );
}

function renderLayout(options: LayoutOptions, path = '/') {
  const router = createMemoryRouter(
    [
      {
        element: <AppLayout {...options} />,
        children: [
          { path: '/', element: <Page heading="Home page" /> },
          { path: '/explore', element: <Page heading="Explore page" /> },
          { path: '/search', element: <Page /> },
          { path: '/my-library', element: <Navigate to="/my-library/subscribed" replace /> },
          { path: '/old-link', element: <Navigate to="/explore" replace /> },
          { path: '/my-library/*', element: <Page heading="My Library page" /> },
        ],
      },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />, { wrapper: ThemeWrapper });
  return router;
}

async function nextFrame() {
  await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));
}

describe('AppLayout', () => {
  test('on its own it shows a header, the tabs, main and a footer', () => {
    renderLayout({ embedded: false, cmsUrl: 'https://library.example' });
    expect(screen.getByRole('banner')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy();
    expect(screen.getByRole('main')).toBeTruthy();
    expect(screen.getByRole('contentinfo').textContent).toContain(`OME ${__OME_VERSION__}`);
    expect(screen.getByRole('link', { name: 'Back to the library website' }).getAttribute('href')).toBe(
      'https://library.example',
    );
    expect(screen.getByRole('link', { name: 'Accessibility' }).getAttribute('href')).toBe('/accessibility');
    expect(screen.getByRole('link', { name: 'Privacy' }).getAttribute('href')).toBe('/privacy');
  });

  test('inside a CMS page it shows no header and no footer of its own', () => {
    renderLayout({ embedded: true });
    expect(screen.queryByRole('banner')).toBeNull();
    expect(screen.queryByRole('contentinfo')).toBeNull();
    expect(screen.queryByRole('main')).toBeNull();
    expect(screen.getByRole('region', { name: 'OME' })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy();
  });

  test('marks the tab of the page and names the page in the title', async () => {
    renderLayout({ embedded: true }, '/explore');
    expect(screen.getByRole('link', { name: 'Explore' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBeNull();
    expect(document.title).toBe('Explore · OME');
  });

  test('marks Home as the section of Search, and the page itself on Home', async () => {
    const router = renderLayout({ embedded: true }, '/search');
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBe('true');

    await act(() => router.navigate('/explore', { state: { fromSearch: '/search?q=python' } }));
    expect(screen.getByRole('link', { name: 'Explore' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBeNull();

    await act(() => router.navigate('/'));
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBe('page');
  });

  test('the skip link is the first stop and moves focus to main', async () => {
    const user = userEvent.setup();
    renderLayout({ embedded: false });
    await user.tab();
    const skip = screen.getByRole('link', { name: 'Skip to content' });
    expect(document.activeElement).toBe(skip);
    await user.click(skip);
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  test('after a link, focus moves to the h1 of the new page, or to main without one', async () => {
    const user = userEvent.setup();
    renderLayout({ embedded: true });
    expect(document.activeElement).toBe(document.body);

    await user.click(screen.getByRole('link', { name: 'To Explore' }));
    await nextFrame();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Explore page' }));

    await user.click(screen.getByRole('link', { name: 'To Search' }));
    await nextFrame();
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'OME' }));
  });

  test('the My Library tab moves focus to its h1, also after its index redirect', async () => {
    const user = userEvent.setup();
    renderLayout({ embedded: true }, '/explore');
    await user.click(screen.getByRole('link', { name: 'My Library' }));
    await nextFrame();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'My Library page' }));
  });

  test('a redirect to another page, such as an old link, leaves the focus alone', async () => {
    renderLayout({ embedded: true }, '/old-link');
    await screen.findByRole('heading', { level: 1, name: 'Explore page' });
    await nextFrame();
    expect(document.activeElement).toBe(document.body);
  });

  test('a section within My Library keeps the focus where it was', async () => {
    const user = userEvent.setup();
    renderLayout({ embedded: true }, '/my-library/subscribed');
    const link = screen.getByRole('link', { name: 'To shared' });
    await user.click(link);
    await nextFrame();
    expect(document.activeElement).toBe(link);
  });

  test('the title of the host page comes back when the app stops', () => {
    document.title = 'Library site';
    const { unmount } = render(
      <RouterProvider
        router={createMemoryRouter([{ path: '*', element: <AppLayout embedded /> }], { initialEntries: ['/explore'] })}
      />,
      { wrapper: ThemeWrapper },
    );
    expect(document.title).toBe('Explore · OME');
    unmount();
    expect(document.title).toBe('Library site');
  });
});
