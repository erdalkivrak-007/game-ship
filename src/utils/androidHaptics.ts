export type HapticEvent =
  | 'fire'
  | 'hit'
  | 'bridge'
  | 'crash'
  | 'modeSwitch'
  | 'patch';

const PATTERNS: Record<HapticEvent, number[]> = {
  fire: [12],
  hit: [24],
  bridge: [45, 30, 85],
  crash: [70, 35, 110],
  modeSwitch: [15],
  patch: [25, 40, 25, 40, 60],
};

/**
 * Triggers Android haptic vibration feedback safely (no-op on unsupported devices or when muted).
 */
export function triggerAndroidHaptic(
  event: HapticEvent,
  enabled = true
): boolean {
  if (!enabled || typeof navigator === 'undefined') return false;
  if (typeof navigator.vibrate !== 'function') return false;
  try {
    return navigator.vibrate(PATTERNS[event]);
  } catch {
    return false;
  }
}
