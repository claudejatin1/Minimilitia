// Values that must be identical on the client and the server.
export const TICK = 30, DT = 1 / TICK, SNAP_EVERY = 2;      // 30 Hz simulation, 15 Hz snapshots
export const INTERP_MS = 130;                                // how far in the past remote players are drawn
export const MAX_REWIND_MS = 350;                            // lag-compensation limit
export const BTN = { JUMP: 1, SPRINT: 2, CROUCH: 4, PRONE: 8, FIRE: 16, ADS: 32, RELOAD: 64, JET: 128, USE: 256, THROW: 512, SHOULDER: 1024, HORN: 2048 };
export const STANCE = { STAND: 0, CROUCH: 1, PRONE: 2 };
export const MODE = { GROUND: 0, AIR: 1, SWIM: 2, LADDER: 3, VAULT: 4, SLIDE: 5, JET: 6, VEHICLE: 7, DEAD: 8 };
export const BODY = { r: 0.33, h: [1.8, 1.25, 0.72], eye: [1.62, 1.12, 0.42] };
export const MOVE = {
  run: 5.2, sprint: 7.3, crouch: 2.7, prone: 1.15, swim: 2.9, ladder: 2.9, accel: 62, airAccel: 17, friction: 11, gravity: 19.5, jump: 7.1, doubleJump: 6.4,
  slideSpeed: 9.4, slideTime: 0.75, slideCooldown: 0.9, adsMul: 0.58, terminal: 38,
  jetThrust: 34, jetMaxUp: 7.2, jetBurn: 0.36, jetRegen: 0.24, jetRegenAir: 0.05, jetAirAccel: 26, jetMaxSide: 8.6, hardLanding: 13.5,
};
export const MAX_HP = 100;
