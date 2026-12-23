import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { messagesApi, messageLinksApi } from '../../../services/api';
import { showToast } from '../../common/ErrorToast';
import MessageForm from '../MessageForm';

jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
jest.mock('../../../services/api', () => ({
  messagesApi: { createWithFormData: jest.fn() },
  messageLinksApi: { create: jest.fn(), list: jest.fn() },
}));
jest.mock('../../common/ErrorToast', () => ({ showToast: jest.fn() }));
jest.mock('../MediaUploader', () => () => null);
jest.mock('../PasscodeCreator', () => () => null);

const links = (count: number) => ({
  data: { links: Array.from({ length: count }, (_, i) => ({ id: 'link-' + i, onetime: true })) },
});

async function submitThreeLinks() {
  (messagesApi.createWithFormData as jest.Mock).mockResolvedValue({
    data: { id: 'message', shareableLink: 'https://example.com/view/message' },
  });
  (messageLinksApi.create as jest.Mock)
    .mockResolvedValueOnce({ data: {} })
    .mockRejectedValueOnce(new Error('network error'))
    .mockResolvedValue({ data: {} });
  render(<MessageForm />);
  fireEvent.change(screen.getByLabelText('Your Surprise Message'), { target: { value: 'Surprise' } });
  fireEvent.click(screen.getByLabelText('Create a one-time link'));
  fireEvent.change(screen.getByLabelText(/number of one-time links/i), { target: { value: '3' } });
  const submit = screen.getByRole('button', { name: 'Create Message' });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  await screen.findByText('2 of 3 one-time links created.');
}

it('reports a partial batch and retries only its missing link on the same message', async () => {
  (messageLinksApi.list as jest.Mock)
    .mockResolvedValueOnce(links(2)).mockResolvedValueOnce(links(2)).mockResolvedValueOnce(links(3));
  await submitThreeLinks();
  expect(showToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'warning' }));
  expect(showToast).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'success' }));
  expect(screen.getAllByRole('listitem')).toHaveLength(2);
  fireEvent.click(screen.getByText('Retry missing links'));
  await screen.findByText('3 of 3 one-time links created.');
  expect(screen.getAllByRole('listitem')).toHaveLength(3);
  expect(screen.queryByText('Retry missing links')).not.toBeInTheDocument();
  expect(messagesApi.createWithFormData).toHaveBeenCalledTimes(1);
  expect(messageLinksApi.create).toHaveBeenCalledTimes(4);
  expect(messageLinksApi.create).toHaveBeenLastCalledWith('message', true);
});

it('checks for a lost acknowledgement and avoids a duplicate when the list was unavailable', async () => {
  (messageLinksApi.list as jest.Mock)
    .mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(links(3));
  await submitThreeLinks();
  fireEvent.click(screen.getByText('Refresh links'));
  await screen.findByText('3 of 3 one-time links created.');
  expect(messageLinksApi.create).toHaveBeenCalledTimes(3);
});

it('does not retry a POST if the missing link has appeared on the server', async () => {
  (messageLinksApi.list as jest.Mock)
    .mockResolvedValueOnce(links(2)).mockResolvedValueOnce(links(3));
  await submitThreeLinks();
  fireEvent.click(screen.getByText('Retry missing links'));
  await screen.findByText('3 of 3 one-time links created.');
  expect(messageLinksApi.create).toHaveBeenCalledTimes(3);
  expect(messagesApi.createWithFormData).toHaveBeenCalledTimes(1);
});
