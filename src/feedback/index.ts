/** Superficie publica del modulo de feedback. */
export { FeedbackProvider, useFeedback, type FeedbackApi } from './FeedbackProvider';
export { useRoomFeedback, type RoomFeedbackParams } from './useRoomFeedback';
export { FEEDBACK_EVENTS, type FeedbackEvent, type FeedbackOptions, type FeedbackChannel } from './events';
export { SOUND_FILES, SOUND_VOLUME } from './sound';
export { HAPTIC_PATTERNS, hapticsSupported } from './haptics';
export { isMuted, setMuted, subscribeMuted } from './settings';
