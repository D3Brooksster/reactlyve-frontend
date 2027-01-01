import { rememberDestination, signInDestination, takeDestination } from './signInDestination';

describe('Sign-in destination', () => {
  it.each([
    '/create',
    '/create?idea=long-distance-2',
    '/dashboard',
    '/profile',
    '/pricing/request/special-occasion',
    '/pricing/request/plus',
    '/pricing/request/creator',
    '/admin',
    '/admin#email-communications',
    '/message/abc-123',
    '/reaction/id_1',
  ])('returns to %s just once', path => {
    rememberDestination(path);
    expect(takeDestination()).toBe(path);
    expect(takeDestination()).toBe('/dashboard');
  });

  it.each([
    null,
    '/login',
    '/admin#other',
    '/pricing/request/free',
    '/pricing/request/not-a-plan',
    '/pricing/request/plus?next=other',
    '//example.com',
    'https://example.com',
    '/m/abc',
    '/create/../login',
    '/create?idea=unknown-1',
    '/create?idea=birthday-1&next=other',
    '/create?idea=birthday-4',
  ])('falls back to the dashboard for %s', path => {
    expect(signInDestination(path)).toBe('/dashboard');
  });
});
