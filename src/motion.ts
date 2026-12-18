import * as T from 'three';
import { signedCurvature } from './geometry';
import { ease, switchSites, cabAxleOffset } from './layout';
import type { Driving } from './driving';

export type MotionSetting = 'sway' | 'banking';
export type MotionConfig = Record<MotionSetting, number>;

const storageKey = 'jaboden.motion.v2';
const maxBankRad = 0.092; // ~5.3 deg inward cant on tightest curves at 100%

export const defaultMotion: MotionConfig = {
  sway: 0.35,
  banking: 0.7,
};

function clampSetting(v: number) {
  return Math.max(0, Math.min(1.5, Number.isFinite(v) ? v : 1));
}

function loadStoredMotion(reduced: boolean): MotionConfig {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) {
      return reduced ? { sway: 0.2, banking: 0.4 } : { ...defaultMotion };
    }
    const parsed = JSON.parse(raw) as Partial<MotionConfig>;
    return {
      sway: clampSetting(parsed.sway ?? defaultMotion.sway),
      banking: clampSetting(parsed.banking ?? defaultMotion.banking),
    };
  } catch {
    return reduced ? { sway: 0.2, banking: 0.4 } : { ...defaultMotion };
  }
}

export function createTrainMotion(reducedMotion = false) {
  const config: MotionConfig = loadStoredMotion(reducedMotion);
  const localMat = new T.Matrix4();
  const localEuler = new T.Euler(0, 0, 0, 'YXZ');
  const localQuat = new T.Quaternion();
  const localPos = new T.Vector3();
  const unitScale = new T.Vector3(1, 1, 1);

  let time = 0;
  let travel = 0;
  let prevZ: number | undefined;
  let prevSpeed = 0;
  let bankRoll = 0;
  let swayRoll = 0;
  let swayPitch = 0;
  let swayX = 0;
  let swayY = 0;
  let joltRoll = 0;
  let joltY = 0;
  let joltSign = 1;

  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(config));
    } catch {
      /* ignore */
    }
  }

  function set(key: MotionSetting, value: number) {
    config[key] = clampSetting(value);
    persist();
  }

  function resetConfig() {
    Object.assign(config, defaultMotion);
    persist();
  }

  function resetState() {
    prevZ = undefined;
    prevSpeed = 0;
    joltSign = 1;
    bankRoll = 0;
    swayRoll = 0;
    swayPitch = 0;
    swayX = 0;
    swayY = 0;
    joltRoll = 0;
    joltY = 0;
  }

  function bankAt(z: number, dir: number, speed: number) {
    if (config.banking <= 0.001) return 0;
    const k = signedCurvature(z, dir);
    // Physical static cant (32%) + dynamic speed-based cant & suspension roll (68%)
    const speedFactor = 0.32 + 0.68 * ease(speed, 1.5, 16);
    const raw = -T.MathUtils.clamp(k * 19.5, -maxBankRad, maxBankRad) * speedFactor * config.banking;
    return T.MathUtils.clamp(raw, -maxBankRad * 1.45, maxBankRad * 1.45);
  }

  function update(run: Driving, dt: number) {
    const stepDt = Math.min(0.1, Math.max(0.001, dt));
    const speed = run.speed;
    const kmh = speed * 3.6;

    // Track distance & time only advance while moving
    if (speed > 0.02) {
      time += stepDt;
      travel += speed * stepDt;
    }

    // Trigger crisp suspension jolt when crossing track switches (wesel)
    if (prevZ !== undefined && speed > 0.8 && Math.abs(run.position - prevZ) < 12) {
      const offset=cabAxleOffset(run.direction,run.gear);
      for (const point of switchSites()) {
        const at=point+offset;
        if ((prevZ < at && run.position >= at) || (prevZ > at && run.position <= at)) {
          const strength = ease(speed, 1, 14) * config.sway;
          joltSign = -joltSign;
          joltRoll += joltSign * 0.014 * strength;
          joltY -= 0.016 * strength;
        }
      }
    }
    prevZ = run.position;

    // Exponential decay on switch jolt
    const joltDecay = Math.exp(-stepDt * 6.5);
    joltRoll *= joltDecay;
    joltY *= joltDecay;

    // Smooth curve banking (cant) leaning INWARD into curves
    const targetBank = bankAt(run.position - run.direction * 3, run.direction, speed);
    const bankAlpha = 1 - Math.exp(-stepDt * 4.2);
    bankRoll += (targetBank - bankRoll) * bankAlpha;

    // Realistic JR 205 bogie suspension sway (roll, lateral hunt, vertical rail-joint heave, accel/brake pitch nod)
    const move = ease(kmh, 1.2, 20) * (0.62 + 0.38 * ease(kmh, 28, 76));
    const curveBoost = 1 + Math.min(0.65, Math.abs(signedCurvature(run.position, run.direction)) * 160);
    const swayAmt = config.sway * move;

    // Rail-joint periodic pulse every ~25 m of rail length
    const joint = Math.pow(Math.max(0, Math.sin(travel * (Math.PI / 25))), 8);

    const targetSwayRoll =
      swayAmt *
        curveBoost *
        (0.0062 * Math.sin(time * 4.15 + travel * 0.09) +
          0.0036 * Math.sin(time * 7.6 + 1.3) +
          0.0018 * Math.sin(travel * 0.42)) +
      joltRoll;

    const targetSwayX =
      swayAmt *
      curveBoost *
      (0.0095 * Math.sin(time * 3.85 + 0.45) + 0.0042 * Math.sin(time * 6.9 + 2.1));

    const targetSwayY =
      swayAmt *
        (0.0068 * Math.sin(time * 10.4) +
          0.0034 * Math.sin(time * 17.8 + 0.8) -
          0.0075 * joint) +
      joltY;

    const accel = T.MathUtils.clamp((speed - prevSpeed) / stepDt, -2.5, 1.8);
    prevSpeed = speed;
    // Nose lifts slightly under traction and dips under heavy braking
    const targetPitch =
      config.sway *
      (T.MathUtils.clamp(accel * 0.0042, -0.0095, 0.0055) +
        move * (0.0016 * Math.sin(time * 8.2 + 0.7) - 0.0022 * joint));

    const swayAlpha = 1 - Math.exp(-stepDt * 11);
    swayRoll += (targetSwayRoll - swayRoll) * swayAlpha;
    swayX += (targetSwayX - swayX) * swayAlpha;
    swayY += (targetSwayY - swayY) * swayAlpha;
    swayPitch += (targetPitch - swayPitch) * (1 - Math.exp(-stepDt * 7.5));
  }

  // Builds a local motion transform around rail-head centerline (x=0, y=0)
  function applyToPose(base: T.Matrix4, out = new T.Matrix4(), rollScale = 1, shiftScale = 1) {
    localEuler.set(swayPitch * shiftScale, 0, (bankRoll + swayRoll) * rollScale, 'YXZ');
    localQuat.setFromEuler(localEuler);
    localPos.set(swayX * shiftScale, swayY * shiftScale, 0);
    localMat.compose(localPos, localQuat, unitScale);
    return out.multiplyMatrices(base, localMat);
  }

  // Per-car roll for exterior 8-car JR 205 consist & opposing traffic
  function carRoll(carZ: number, carIndex: number, dir: number, speed: number, includeSway = true) {
    const bank = bankAt(carZ, dir, speed);
    if (!includeSway || config.sway <= 0.001) return bank;
    const carSway = swayRoll * 0.88 * Math.cos(carIndex * 0.72);
    return bank + carSway;
  }

  function isSettling() {
    return (
      Math.abs(bankRoll) > 0.0004 ||
      Math.abs(swayRoll) > 0.0003 ||
      Math.abs(swayPitch) > 0.0003 ||
      Math.abs(swayX) > 0.0003 ||
      Math.abs(swayY) > 0.0003
    );
  }

  return {
    get: () => ({ ...config }),
    set,
    resetConfig,
    resetState,
    update,
    applyToPose,
    carRoll,
    isSettling,
    get bankRoll() {
      return bankRoll;
    },
    get swayRoll() {
      return swayRoll;
    },
    get joltRoll() {
      return joltRoll;
    },
  };
}
