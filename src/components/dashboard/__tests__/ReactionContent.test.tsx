import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Reaction } from '../../../types/reaction';
import ReactionContent from '../ReactionContent';

jest.mock('../../../services/api', () => ({ reactionsApi: {} }));
jest.mock('../../../utils/mediaHelpers', () => ({
  getTransformedCloudinaryUrl: (url: string) => url,
}));

const reaction: Reaction = {
  id: 'reaction',
  messageId: 'message',
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  videoUrl: 'reaction.mp4',
  thumbnailUrl: 'poster.jpg',
  downloadUrl: 'download.mp4',
  duration: 15,
  replies: [
    { id: 'a', text: 'Hi', createdAt: '2026-01-01', mediaType: 'audio/webm', mediaUrl: 'a.webm' },
    { id: 'b', text: '', createdAt: '2026-01-01', mediaType: 'video', mediaUrl: 'b.mp4' },
  ],
};

const originalObserver = Object.getOwnPropertyDescriptor(window, 'IntersectionObserver');
const observers = new Map<Element, { enter: () => void; disconnect: jest.Mock }>();

beforeEach(() => {
  Object.defineProperty(window, 'IntersectionObserver', {
    configurable: true,
    value: class {
      disconnect = jest.fn();
      constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
      observe(node: Element) {
        observers.set(node, {
          enter: () => this.callback([{ isIntersecting: true }]),
          disconnect: this.disconnect,
        });
      }
    },
  });
});

afterEach(() => {
  cleanup();
  observers.clear();
  jest.restoreAllMocks();
  if (originalObserver) Object.defineProperty(window, 'IntersectionObserver', originalObserver);
  else Reflect.deleteProperty(window, 'IntersectionObserver');
});

it('defers offscreen players while keeping text and download links available', () => {
  const { container, unmount } = render(<ReactionContent reaction={reaction} />);
  expect(container.querySelector('video, audio')).toBeNull();
  expect(screen.getByText('Hi')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Download reaction' })).toHaveAttribute('href', 'download.mp4');

  const observer = observers.get(screen.getByRole('button', { name: 'Load reaction video' }).parentElement!)!;
  act(observer.enter);
  expect(observer.disconnect).toHaveBeenCalled();
  expect(container.querySelectorAll('video')).toHaveLength(1);
  expect(container.querySelector('video')).toHaveAttribute('poster', 'poster.jpg');
  expect(container.querySelector('video')).toHaveAttribute('preload', 'none');
  expect(container.querySelector('audio')).toBeNull();
  unmount();
  for (const { disconnect } of observers.values()) expect(disconnect).toHaveBeenCalled();
});

it('lets users load a reply on demand and press play before metadata arrives', () => {
  const play = jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  render(<ReactionContent reaction={reaction} />);
  fireEvent.click(screen.getByRole('button', { name: 'Load audio reply' }));
  const audio = screen.getByLabelText('Audio reply');
  expect(audio).toHaveAttribute('src', 'a.webm');
  expect(audio).toHaveAttribute('preload', 'none');

  fireEvent.click(screen.getByRole('button', { name: 'Load video reply' }));
  const button = screen.getByRole('button', { name: 'Play video' });
  expect(button).toHaveFocus();
  expect(play).not.toHaveBeenCalled();
  fireEvent.click(button);
  expect(play).toHaveBeenCalledTimes(1);
});
