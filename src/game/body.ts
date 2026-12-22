/** The player's collision capsule, in metres. */
export const RADIUS = 0.3, LENGTH = 0.5, FLOAT = 0.2;
/** Height of the controller's centre above the player's feet. */
export const CENTRE = LENGTH / 2 + RADIUS + FLOAT;

/** Move a towards b, the same way at any frame rate. */
export const ease = (a: number, b: number, rate: number, dt: number) => b + (a - b) * Math.exp(-rate * dt);
