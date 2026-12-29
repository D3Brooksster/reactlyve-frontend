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
  terms.innerHTML =
    '<label><input type="checkbox">Terms of use</label><button>Confirm agreement</button>';
  const confirm = jest.fn();
  terms.querySelector('button')!.onclick = confirm;
  ready();
  expect(screen.getByRole('checkbox', { name: 'Terms of use' })).toBeVisible();
  expect(screen.getByText('This policy is unavailable.')).not.toBeVisible();
  unmount();
  expect(source).toContainElement(terms as HTMLElement);
  render(
    <StrictMode>
      <PolicyConfirmations />
    </StrictMode>
  );
  fireEvent.click(screen.getByRole('button', { name: 'Confirm agreement' }));
  expect(confirm).toHaveBeenCalledTimes(1);
});

it('keeps the SDK edition local and opens it without changing the agreement', () => {
  const source = prepareEmbed();
  const terms = source.querySelector('[data-acceptthis-agreement="terms"]')!;
  const hosted = 'https://api.acceptthis.co.uk/p/3b7e89a8-3c94-4bbd-a228-fb6d2475bdfb/terms';
  terms.innerHTML = `<label><input type="checkbox">I agree to the <a href="${hosted}?area=*&lang=en&source=4&v=4">Terms of Use</a></label>`;
  ready();
  render(<PolicyConfirmations />);
  const link = screen.getByRole('link', { name: 'Terms of Use' });
  expect(link).toHaveAttribute('href', '/terms?v=4');
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  fireEvent.click(link);
  expect(screen.getByRole('checkbox')).not.toBeChecked();
  link.setAttribute('href', `${hosted}?area=*&lang=en&source=5&v=5`);
  act(() => {
    window.dispatchEvent(new Event('acceptthis:change'));
  });
  expect(link).toHaveAttribute('href', '/terms?v=5');
});
