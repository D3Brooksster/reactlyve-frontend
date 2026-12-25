import { StrictMode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import PolicyConfirmations from '../PolicyConfirmations';

function prepareEmbed() {
  const source = document.createElement('div');
  source.id = 'policy-confirmations';
  source.hidden = true;
  source.innerHTML = `
    <div data-acceptthis-agreement="terms"></div>
    <div data-acceptthis-agreement="acceptable">This policy is unavailable.</div>
  `;
  document.body.append(source);
  return source;
}

function ready() {
  window.AcceptThis = {
    getState: () => ({ status: 'pending', choices: {} }),
    openPreferences: jest.fn(),
  };
  act(() => {
    window.dispatchEvent(new Event('acceptthis:ready'));
  });
}

afterEach(() => {
  document.getElementById('policy-confirmations')?.remove();
  delete window.AcceptThis;
});

it('hides unpublished policies even when the embed started before the page', () => {
  prepareEmbed();
  ready();
  render(<PolicyConfirmations />);
  expect(screen.queryByRole('heading')).toBeNull();
  expect(screen.getByText('This policy is unavailable.')).not.toBeVisible();
});

it('shows only published controls and keeps their native handlers on route changes', () => {
  const source = prepareEmbed();
  const { unmount } = render(<PolicyConfirmations />);
  expect(screen.queryByRole('heading')).toBeNull();
  const terms = source.querySelector('[data-acceptthis-agreement="terms"]')!;
  terms.innerHTML = '<label><input type="checkbox">Terms of use</label><button>Confirm agreement</button>';
  const confirm = jest.fn();
  terms.querySelector('button')!.onclick = confirm;
  ready();
  expect(screen.getByRole('checkbox', { name: 'Terms of use' })).toBeVisible();
  expect(screen.getByText('This policy is unavailable.')).not.toBeVisible();
  unmount();
  expect(source).toContainElement(terms as HTMLElement);
  render(<StrictMode><PolicyConfirmations /></StrictMode>);
  fireEvent.click(screen.getByRole('button', { name: 'Confirm agreement' }));
  expect(confirm).toHaveBeenCalledTimes(1);
});
