import { StreamAudioQuality } from '@repo/contracts';

export const AUDIO_QUALITY_LABELS: Record<StreamAudioQuality | 'auto', string> = {
  auto: 'Auto',
  [StreamAudioQuality.lossless]: 'Lossless',
  [StreamAudioQuality.high]: 'High',
  [StreamAudioQuality.standard]: 'Standard',
  [StreamAudioQuality.low]: 'Low',
};
