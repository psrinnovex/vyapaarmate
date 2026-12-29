/**
 * The two clay people who stand on the street where there are no shops to show (ui/street-person.tsx,
 * apps/mobile/src/screens/street-person.tsx): the shopkeeper who waves where VyapaarMate opens soon, and the
 * customer who looks around with a magnifying glass where no shop reaches yet. Each is four pictures of one
 * size laid over each other, so the head, the eyelids and one arm move on their own.
 * scripts/generate-festival-scenes.mjs draws them.
 */
export type Person = "keeper" | "seeker";
export const LAYERS = ["body", "head", "blink", "arm"] as const;
export type Layer = (typeof LAYERS)[number];

export const personPicture = (who: Person, layer: Layer) => `/festival/people/${who}-${layer}.webp`;
export const PERSON_SHAPE = 352 / 440;
/** What each part turns around, in shares of the picture (SHOULDER and NECK in scripts/scenes/street.js). */
export const JOINTS = { feet: "50% 96%", neck: "50% 50.5%", shoulder: "65.6% 54.2%" };

/** Pins that come up one after another where shops will be: the left edge in shares of the scene, the rest in pixels. */
export const PINS = [
  { x: 0.06, up: 40, size: 40 },
  { x: 0.24, up: 64, size: 32 },
  { x: 0.4, up: 28, size: 44 }
] as const;
/** Seconds for one round of the pins, of the wave, of a look to both sides, and between two blinks. */
export const ROUNDS = { pins: 7.2, wave: 4.8, look: 6, blink: 4.1 };
