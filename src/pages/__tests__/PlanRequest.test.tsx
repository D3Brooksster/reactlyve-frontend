import type { ReactNode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PlanRequest from '../PlanRequest';

jest.mock(
  '../../layouts/MainLayout',
  () =>
    function TestLayout({ children }: { children: ReactNode }) {
      return <div>{children}</div>;
    }
);
jest.mock('../../components/constants/apiRoutes', () => ({
  AUTH_ROUTES: { SUBSCRIPTION_AGREEMENT: '/api/auth/subscription-agreement' },
}));

const originalFetch = window.fetch;
const request = jest.fn();
const policy = { kind: 'subscription', version: 3, emailRequired: true };
const challenge = 'example-challenge';
const pending = { challenge, policies: [policy] };
const confirmed = { current: true, version: policy.version };
const response = (status: number, data = {}) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => data,
});

beforeEach(() => {
  window.fetch = request;
  request.mockReset();
});

afterEach(() => {
  window.fetch = originalFetch;
});

async function openPlan(id = 'plus') {
  await act(async () => {
    render(
      <MemoryRouter initialEntries={['/pricing/request/' + id]}>
        <Routes>
          <Route path="/pricing/request/:planId" element={<PlanRequest />} />
          <Route path="/pricing" element={<p>Public pricing</p>} />
        </Routes>
      </MemoryRouter>
    );
  });
}

async function accept() {
  await act(async () => {
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Accept and continue' }));
  });
}

it('records explicit confirmation of the displayed terms before offering an email draft', async () => {
  request
    .mockResolvedValueOnce(response(200, pending))
    .mockResolvedValueOnce(response(200, confirmed));
  await openPlan();
  expect(request).toHaveBeenCalledWith(
    '/api/auth/subscription-agreement',
    expect.objectContaining({ credentials: 'include', cache: 'no-store' })
  );
  const box = screen.getByRole('checkbox', { name: 'I agree to the Subscription Terms.' });
  expect(box).not.toBeChecked();
  expect(box).toHaveAccessibleDescription(/account email address to AcceptThis/);
  expect(screen.getByRole('link', { name: /read subscription terms/i })).toHaveAttribute(
    'href',
    '/subscription-terms?v=3'
  );
  const terms = screen.getByRole('link', { name: /read subscription terms/i });
  expect(terms).toHaveAttribute('target', '_blank');
  fireEvent.click(terms);
  expect(box).not.toBeChecked();
  expect(screen.getByText(/opening an email draft places no order/i)).toHaveTextContent(
    /written offer/i
  );
  expect(screen.getByRole('button', { name: 'Accept and continue' })).toBeDisabled();
  expect(screen.queryByRole('link', { name: 'Open email draft' })).not.toBeInTheDocument();
  expect(request).toHaveBeenCalledTimes(1);
  await accept();
  expect(request).toHaveBeenLastCalledWith(
    '/api/auth/subscription-agreement',
    expect.objectContaining({
      method: 'POST',
      credentials: 'include',
      body: JSON.stringify({ challenge, agreements: [{ ...policy, agreed: true }] }),
    })
  );
  expect(screen.getByRole('status')).toHaveTextContent('Version 3');
  expect(screen.getByRole('link', { name: /read subscription terms/i })).toHaveAttribute(
    'href',
    '/subscription-terms?v=3'
  );
  const draft = new URL(
    screen.getByRole('link', { name: 'Open email draft' }).getAttribute('href')!
  );
  expect(draft.protocol).toBe('mailto:');
  expect(draft.pathname).toBe('billing@reactlyve.com');
  expect(draft.searchParams.get('subject')).toBe('Reactlyve Plus request');
  expect(draft.searchParams.get('body')).toContain('written offer for Plus');
  expect(draft.searchParams.get('body')).not.toContain(challenge);
});

it('reuses an existing current receipt for a one-off credit without a second submission', async () => {
  request.mockResolvedValueOnce(response(200, confirmed));
  await openPlan('special-occasion');
  expect(screen.getByRole('heading')).toHaveTextContent('Request Special Occasion');
  expect(screen.getByRole('link', { name: 'Open email draft' })).toHaveAttribute(
    'href',
    expect.stringContaining('Special%20Occasion')
  );
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});

it('drops the earlier checkbox choice when terms change during confirmation', async () => {
  request
    .mockResolvedValueOnce(response(200, pending))
    .mockResolvedValueOnce(response(409))
    .mockResolvedValueOnce(response(200, { challenge, policies: [{ ...policy, version: 4 }] }));
  await openPlan();
  await accept();
  expect(screen.getByRole('alert')).toHaveTextContent(/terms changed/);
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Reload terms' }));
  });
  expect(screen.getByRole('checkbox')).not.toBeChecked();
  expect(screen.getByRole('link', { name: /version 4/i })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Accept and continue' })).toBeDisabled();
});

it.each([response(503), response(200, { current: true, version: 5 }), response(200, {})])(
  'requires a matching server confirmation after submission (%o)',
  async result => {
    request.mockResolvedValueOnce(response(200, pending)).mockResolvedValueOnce(result);
    await openPlan();
    await accept();
    expect(screen.getByRole('alert')).toHaveTextContent(/couldn’t verify/);
    expect(screen.queryByRole('link', { name: 'Open email draft' })).toBeNull();
  }
);

it('returns to the selected option after an expired login', async () => {
  request.mockResolvedValueOnce(response(401));
  await openPlan('creator');
  expect(screen.getByRole('link', { name: 'Sign in again' })).toHaveAttribute(
    'href',
    '/login?redirect=%2Fpricing%2Frequest%2Fcreator'
  );
});

it('reactivates account policy review if account terms change while a request is open', async () => {
  const handler = jest.fn();
  window.addEventListener('reactlyve:policy-review', handler, { once: true });
  request.mockResolvedValueOnce(response(428));
  await openPlan();
  expect(handler).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('link', { name: 'Open email draft' })).toBeNull();
});

it.each([{ kind: 'terms' }, { version: 0 }, { emailRequired: 'yes' }, { email: 'invalid' }])(
  'refuses unexpected review fields (%o)',
  async extra => {
    request.mockResolvedValueOnce(
      response(200, { challenge, policies: [{ ...policy, ...extra }] })
    );
    await openPlan();
    expect(screen.getByRole('alert')).toHaveTextContent(/couldn’t load/);
    expect(screen.queryByRole('checkbox')).toBeNull();
  }
);

it.each(['free', 'unknown'])('does not request Subscription Terms for %s', async id => {
  await openPlan(id);
  expect(screen.getByText('Public pricing')).toBeVisible();
  expect(request).not.toHaveBeenCalled();
});
