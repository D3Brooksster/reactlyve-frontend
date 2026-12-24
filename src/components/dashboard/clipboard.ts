import toast from 'react-hot-toast';

export async function copyText(text: string, label: 'Link' | 'Passcode') {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${label} copied`);
  } catch {
    toast.error(`Couldn’t copy the ${label.toLowerCase()}. Select the text and copy it manually.`);
  }
}
