import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Footer from '../../components/common/Footer';
import ScrollToTop from '../../components/common/ScrollToTop';
import Policy from '../Policy';
import { policyPath, policyTitles, type PolicyKind } from '../../utils/policies';

jest.mock(
  '../../layouts/MainLayout',
  () =>
    function TestLayout({ children }: { children: ReactNode }) {
      return <main>{children}</main>;
    }
);
jest.mock('../../components/constants/apiRoutes', () => ({
  API_BASE_URL: 'https://example.com/api',
}));

const originalFetch = window.fetch;
const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
const request = jest.fn();
const hosted = 'https://api.acceptthis.co.uk/p/3b7e89a8-3c94-4bbd-a228-fb6d2475bdfb';
const response = (status: number, content?: unknown) => ({
  status,
  ok: status === 200,
  json: async () => content,
});
const publication = (kind: PolicyKind, html = '<p>Published text</p>') =>
  response(200, { kind, version: 7, publishedAt: '2026-12-25T12:30:00Z', html });

function reader(kind: PolicyKind, search = '') {
  return (
    <MemoryRouter initialEntries={[policyPath(kind) + search]}>
      <Policy kind={kind} />
    </MemoryRouter>
  );
}

beforeEach(() => {
  request.mockReset();
  window.fetch = request;
});

afterEach(() => {
  window.fetch = originalFetch;
  delete window.AcceptThis;
  HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
  jest.useRealTimers();
});

it.each(Object.keys(policyTitles) as PolicyKind[])(
  'loads the published %s policy without credentials and keeps reading and navigation local',
  async kind => {
    request.mockResolvedValueOnce(publication(kind));
    render(reader(kind));
    expect(screen.getByRole('heading', { level: 1, name: policyTitles[kind] })).toBeVisible();
    expect(await screen.findByText('Published text')).toBeVisible();
    const documents = screen.getByRole('group', { name: 'Policy documents' });
    expect(within(documents).getAllByRole('link')).toHaveLength(6);
    expect(within(documents).getByRole('link', { current: 'page' })).toHaveAttribute(
      'href',
      policyPath(kind)
    );
    const controls = screen.getByRole('group', { name: 'Privacy controls' });
    expect(within(controls).getByRole('button', { name: 'Cookie choices' })).toBeVisible();
    expect(within(controls).getByRole('link', { name: 'Privacy requests' })).toHaveAttribute(
      'href',
      '/privacy#privacy-requests'
    );
    expect(screen.queryByRole('link', { name: /version on acceptthis/i })).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText('Version 7')).toBeVisible();
    expect(screen.getByText('Published 25 December 2026')).toBeVisible();
    const centre = screen.queryByRole('link', { name: /AcceptThis preference centre/i });
    if (kind === 'privacy') expect(centre).toBeVisible();
    else expect(centre).toBeNull();
    expect(request).toHaveBeenCalledWith(
      `https://example.com/api/policies/${kind}`,
      expect.objectContaining({ credentials: 'omit', cache: 'no-store' })
    );
  }
);

it('keeps privacy requests available from the footer even if the notice cannot load', async () => {
  request.mockResolvedValueOnce(response(404));
  HTMLElement.prototype.scrollIntoView = jest.fn();
  render(
    <MemoryRouter initialEntries={['/about']}>
      <Routes>
        <Route path="/about" element={<main />} />
        <Route
          path="/privacy"
          element={
            <>
              <ScrollToTop />
              <Policy kind="privacy" />
            </>
          }
        />
      </Routes>
      <Footer />
    </MemoryRouter>
  );
  const link = screen.getByRole('link', { name: 'Privacy requests' });
  expect(link).toHaveAttribute('href', '/privacy#privacy-requests');
  expect(screen.getByRole('button', { name: 'Cookie choices' })).toBeVisible();
  fireEvent.click(link);
  expect(await screen.findByRole('alert')).toHaveTextContent(/unpublished/);

  const panel = screen.getByRole('complementary', { name: 'Privacy requests' });
  expect(panel).toHaveAttribute('id', 'privacy-requests');
  expect(panel).toHaveFocus();
  link.focus();
  fireEvent.click(link);
  expect(panel).toHaveFocus();
  expect(panel.scrollIntoView).toHaveBeenCalledTimes(2);
  expect(panel).toHaveTextContent(/one-time link/);
  const centre = within(panel).getByRole('link', { name: /AcceptThis preference centre/i });
  expect(centre).toHaveAttribute(
    'href',
    'https://acceptthis.co.uk/#preferences/3b7e89a8-3c94-4bbd-a228-fb6d2475bdfb'
  );
  expect(centre).toHaveAttribute('target', '_blank');
  expect(centre).toHaveAttribute('rel', 'noopener noreferrer');
  expect(within(panel).getByRole('link', { name: 'support@reactlyve.com' })).toHaveAttribute(
    'href',
    'mailto:support@reactlyve.com'
  );
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith(
    'https://example.com/api/policies/privacy',
    expect.anything()
  );
});

it('focuses a direct privacy request and offers both actions before the article loads', async () => {
  const user = userEvent.setup();
  request.mockImplementationOnce(() => new Promise(() => {}));
  HTMLElement.prototype.scrollIntoView = jest.fn();
  render(
    <MemoryRouter initialEntries={['/privacy#privacy-requests']}>
      <ScrollToTop />
      <Policy kind="privacy" />
    </MemoryRouter>
  );
  expect(screen.getByRole('complementary', { name: 'Privacy requests' })).toHaveFocus();
  await user.tab();
  expect(screen.getByRole('link', { name: /AcceptThis preference centre/i })).toHaveFocus();
  await user.tab();
  expect(screen.getByRole('link', { name: 'support@reactlyve.com' })).toHaveFocus();
  await user.tab();
  expect(screen.getByRole('link', { name: /How email measurement works/i })).toHaveFocus();
  expect(screen.getByRole('status')).toBeVisible();
});

it('keeps Markdown structure and safe absolute links while stripping active content', async () => {
  request.mockResolvedValueOnce(
    publication(
      'terms',
      `<h2 id="override" style="color:red">Sharing</h2>
      <ul><li><strong>Ask first</strong></li></ul>
      <a href="https://example.org" data-extra="bad" onclick="bad()">Help</a>
      <a href="mailto:support@example.org">Support</a>
      <a href="javascript:alert(1)">Unsafe</a><a href="//example.com">Relative</a>
      <a href="data:text/html,bad">Data</a><a href="tel:555">Phone</a>
      <svg></svg><img src="/tracking"><iframe src="/other"></iframe>
      <button>Extra</button><script>bad()</script><style>h1{display:none}</style>`
    )
  );
  render(reader('terms'));
  const heading = await screen.findByRole('heading', { name: 'Sharing' });
  expect(heading).not.toHaveAttribute('id');
  expect(heading).not.toHaveAttribute('style');
  expect(screen.getByRole('listitem')).toHaveTextContent('Ask first');
  expect(screen.getByRole('link', { name: 'Help' })).toHaveAttribute('href', 'https://example.org');
  expect(screen.getByRole('link', { name: 'Support' })).toHaveAttribute(
    'href',
    'mailto:support@example.org'
  );
  const article = screen.getByRole('article');
  expect(within(article).getAllByRole('link')).toHaveLength(2);
  expect(article.querySelector('script,iframe,img,style,button,[onclick],[data-extra]')).toBeNull();
});

it.each([
  { kind: 'cookies', version: 1, html: '<p>Wrong page</p>' },
  { kind: 'privacy', version: 0, html: '<p>Wrong version</p>' },
  { kind: 'privacy', version: 1, html: '<script>no text</script>' },
  { kind: 'privacy', version: 1, html: '<p>Invalid date</p>', publishedAt: 'never' },
])('rejects invalid publications instead of showing them (%o)', async data => {
  request.mockResolvedValueOnce(response(200, data));
  render(reader('privacy'));
  expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t load/);
  expect(screen.queryByText(/version \d/i)).toBeNull();
  expect(
    screen.getByRole('link', { name: /view the latest version on acceptthis/i })
  ).toHaveAttribute('href', `${hosted}/privacy?area=*&lang=en`);
});

it('labels a recent outage copy, clears it on unpublishing and allows a retry', async () => {
  request
    .mockResolvedValueOnce(publication('ai'))
    .mockResolvedValueOnce(response(503))
    .mockResolvedValueOnce(response(404))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(publication('ai', '<p>New version</p>'));
  const first = render(reader('ai'));
  await screen.findByText('Published text');
  first.unmount();
  render(reader('ai'));
  expect(await screen.findByRole('alert')).toHaveTextContent(/recent copy/);
  expect(screen.getByText('Published text')).toBeVisible();
  const retry = () => fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  retry();
  expect(await screen.findByRole('alert')).toHaveTextContent(/unpublished/);
  expect(screen.queryByText('Published text')).toBeNull();
  retry();
  expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t load/);
  expect(screen.queryByText('Published text')).toBeNull();
  retry();
  expect(await screen.findByText('New version')).toBeVisible();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('never uses a copy older than five minutes', async () => {
  jest.useFakeTimers();
  request.mockResolvedValueOnce(publication('subscription')).mockResolvedValueOnce(response(503));
  const first = render(reader('subscription'));
  await screen.findByText('Published text');
  first.unmount();
  jest.advanceTimersByTime(5 * 60 * 1000);
  render(reader('subscription'));
  expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t load/);
  expect(screen.queryByText('Published text')).toBeNull();
});

it('cancels obsolete requests and offers retry if the next page times out', async () => {
  jest.useFakeTimers();
  request.mockImplementation(
    (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('aborted')));
      })
  );
  const page = render(reader('terms'));
  expect(screen.getByRole('status')).toBeVisible();
  page.rerender(reader('cookies'));
  expect(request.mock.calls[0][1].signal.aborted).toBe(true);
  await act(async () => {
    jest.advanceTimersByTime(10000);
  });
  expect(request.mock.calls[1][1].signal.aborted).toBe(true);
  expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
  expect(
    screen.getByRole('link', { name: /view the latest version on acceptthis/i })
  ).toHaveAttribute('href', `${hosted}/cookies?area=*&lang=en`);
});

it('offers a retry and only the requested source when an exact edition is unavailable', async () => {
  request
    .mockResolvedValueOnce(publication('terms', '<p>Different edition</p>'))
    .mockResolvedValueOnce(
      response(200, {
        kind: 'terms',
        version: 4,
        publishedAt: '2026-10-05T09:00:00Z',
        html: '<p>Edition four</p>',
      })
    );
  render(reader('terms', '?v=4'));
  expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t load version 4/);
  expect(screen.getByRole('link', { current: 'page' })).toHaveAttribute('href', '/terms?v=4');
  expect(screen.queryByText('Different edition')).toBeNull();
  expect(screen.getByRole('link', { name: /view version 4 on acceptthis/i })).toHaveAttribute(
    'href',
    `${hosted}/terms?area=*&lang=en&source=4&v=4`
  );
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Edition four')).toBeVisible();
  expect(screen.getByText('Version 4')).toBeVisible();
  expect(request).toHaveBeenCalledTimes(2);
  for (const [url] of request.mock.calls)
    expect(url).toBe('https://example.com/api/policies/terms?v=4');
});

it('does not fall back to the latest policy for an invalid edition link', () => {
  render(reader('terms', '?v=0'));
  expect(screen.getByRole('alert')).toHaveTextContent(/invalid/);
  expect(screen.getByRole('link', { name: 'support@reactlyve.com' })).toHaveAttribute(
    'href',
    'mailto:support@reactlyve.com'
  );
  expect(request).not.toHaveBeenCalled();
});

it('keeps private and guest progress intact and uses the current cookie manager by keyboard', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/m/private-message?passcode=1234']}>
      <Footer />
    </MemoryRouter>
  );
  const links = screen.getByRole('navigation', { name: 'Footer policies and choices' });
  for (const link of within(links).getAllByRole('link')) {
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link.getAttribute('href')).not.toMatch(/1234|private-message/);
  }
  const button = screen.getByRole('button', { name: 'Cookie choices' });
  button.focus();
  await user.keyboard('{Enter}');
  expect(screen.getByRole('alert')).toHaveTextContent(/unavailable.*browser settings/);
  const unavailable = jest.fn();
  window.AcceptThis = {
    getState: () => ({ status: 'unavailable', choices: {} }),
    openPreferences: unavailable,
  };
  await user.keyboard(' ');
  expect(unavailable).not.toHaveBeenCalled();
  const open = jest.fn().mockImplementationOnce(() => {
    throw new Error('SDK offline');
  });
  window.AcceptThis = {
    getState: () => ({ status: 'pending', choices: {} }),
    openPreferences: open,
  };
  await user.keyboard('{Enter}');
  expect(screen.getByRole('alert')).toBeVisible();
  await user.keyboard(' ');
  expect(open).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole('alert')).toBeNull();
  await user.tab();
  expect(screen.getByRole('link', { name: 'Privacy requests' })).toHaveFocus();
});
