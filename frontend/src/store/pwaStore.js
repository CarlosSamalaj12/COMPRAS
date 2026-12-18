import { create } from 'zustand';
import { isIOSDevice, isStandaloneMode } from '../services/pwaService.js';

export const usePwaStore = create(() => ({
  installPrompt: null,
  installed: typeof window !== 'undefined' ? isStandaloneMode() : false,
  isIOS: typeof navigator !== 'undefined' ? isIOSDevice() : false,
  dismissed: false
}));

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    usePwaStore.setState({ installPrompt: event });
  });

  window.addEventListener('appinstalled', () => {
    usePwaStore.setState({ installPrompt: null, installed: true, dismissed: true });
  });
}

export async function promptInstall() {
  const prompt = usePwaStore.getState().installPrompt;
  if (!prompt) return false;
  prompt.prompt();
  const choice = await prompt.userChoice;
  usePwaStore.setState({ installPrompt: null });
  return choice?.outcome === 'accepted';
}
