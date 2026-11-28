let activeAudio: HTMLAudioElement | undefined;

browser.runtime.onMessage.addListener((message: { type?: string; src?: string; volume?: number }, sender, reply) => {
  if (sender.id !== browser.runtime.id || message?.type !== 'play-sound' || typeof message.src !== 'string') return false;
  const localSounds = browser.runtime.getURL('/sounds/bell.ogg').replace(/bell\.ogg$/, '');
  if (!message.src.startsWith(localSounds) && !/^data:audio\/[^,]+;base64,/i.test(message.src)) return false;
  if (message.volume !== undefined && (typeof message.volume !== 'number' || !Number.isFinite(message.volume))) return false;
  activeAudio?.pause();
  const audio = new Audio(message.src);
  activeAudio = audio;
  audio.volume = Math.max(0, Math.min(1, message.volume ?? 1));
  audio.play().then(() => reply(true), () => reply(false));
  return true;
});
