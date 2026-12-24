import { rememberDestination, signInDestination, takeDestination } from './signInDestination';

describe('Sign-in destination', () => {
  it.each(['/create', '/dashboard', '/profile', '/admin', '/message/abc-123', '/reaction/id_1'])(
    'returns to %s just once',
    path => {
      rememberDestination(path);
      expect(takeDestination()).toBe(path);
      expect(takeDestination()).toBe('/dashboard');
    }
  );

  it.each([null, '/login', '//example.com', 'https://example.com', '/m/abc', '/create/../login'])(
    'falls back to the dashboard for %s',
    path => {
      expect(signInDestination(path)).toBe('/dashboard');
    }
  );
});
