import { DetectionResult, FaceFeature, Point } from 'expo-face-detector';
import { FacePoseId } from '../types/faceCapture';

export type ValidationMetrics = {
  yaw: number | null;
  roll: number | null;
  pitch: number | null;
  leftEyeOpenProbability: number | null;
  rightEyeOpenProbability: number | null;
  facesDetected: number;
  faceWidthRatio: number | null;
  faceHeightRatio: number | null;
  horizontalMarginRatio: number | null;
  topMarginRatio: number | null;
  bottomMarginRatio: number | null;
  fullHeadVisible: boolean;
};

export type ValidationResult = {
  ok: boolean;
  message: string;
  metrics: ValidationMetrics;
};

type LandmarkSet = {
  leftEye: Point;
  rightEye: Point;
  nose: Point;
  mouth: Point;
};

type FaceFrameMetrics = {
  faceWidthRatio: number;
  faceHeightRatio: number;
  horizontalMarginRatio: number;
  topMarginRatio: number;
  bottomMarginRatio: number;
};

function buildEmptyMetrics(facesDetected: number): ValidationMetrics {
  return {
    yaw: null,
    roll: null,
    pitch: null,
    leftEyeOpenProbability: null,
    rightEyeOpenProbability: null,
    facesDetected,
    faceWidthRatio: null,
    faceHeightRatio: null,
    horizontalMarginRatio: null,
    topMarginRatio: null,
    bottomMarginRatio: null,
    fullHeadVisible: false,
  };
}

export const FACE_VALIDATION_THRESHOLDS = {
  framing: {
    minHorizontalMarginRatio: 0.08,
    minTopMarginRatio: 0.07,
    minBottomMarginRatio: 0.1,
    minFaceHeightRatio: 0.28,
    maxFaceHeightRatio: 0.78,
    minFaceWidthRatio: 0.22,
    maxFaceWidthRatio: 0.7,
  },
  front: {
    maxAbsYaw: 12,
    maxAbsRoll: 12,
  },
  side: {
    minAbsYaw: 16,
    maxAbsRoll: 15,
  },
  vertical: {
    maxAbsYaw: 20,
    maxAbsRoll: 18,
    downMinPitch: 0.28,
    downFallbackMinPitch: 0.22,
    upMaxPitch: 0.55,
    upFallbackMaxPitch: 0.6,
    downMinTopMarginRatio: 0.03,
    downMinBottomMarginRatio: 0.01,
    downMinFaceHeightRatio: 0.18,
    downBottomVsTopMarginRatio: 0.9,
    upMinTopMarginRatio: 0.01,
    upMinBottomMarginRatio: 0.04,
    upMinFaceHeightRatio: 0.22,
  },
  eyesClosed: {
    maxAbsYaw: 12,
    maxAbsRoll: 12,
    maxEyeOpenProbability: 0.35,
  },
} as const;

function normalizeAngle(angle?: number): number | null {
  if (typeof angle !== 'number' || Number.isNaN(angle)) {
    return null;
  }

  if (angle > 180) {
    return angle - 360;
  }

  return angle;
}

function getFaceFrameMetricsFromSize(
  imageWidth: number,
  imageHeight: number,
  face: FaceFeature,
): FaceFrameMetrics {
  const { origin, size } = face.bounds;
  const left = origin.x;
  const top = origin.y;
  const right = origin.x + size.width;
  const bottom = origin.y + size.height;
  const faceHeightRatio = size.height / imageHeight;
  const faceWidthRatio = size.width / imageWidth;

  return {
    faceWidthRatio,
    faceHeightRatio,
    horizontalMarginRatio: Math.min(left, imageWidth - right) / imageWidth,
    topMarginRatio: top / imageHeight,
    bottomMarginRatio: (imageHeight - bottom) / imageHeight,
  };
}

function hasFullHeadVisible(result: DetectionResult, face: FaceFeature): boolean {
  const frameMetrics = getFaceFrameMetricsFromSize(
    result.image.width,
    result.image.height,
    face,
  );

  return (
    frameMetrics.horizontalMarginRatio >=
      FACE_VALIDATION_THRESHOLDS.framing.minHorizontalMarginRatio &&
    frameMetrics.topMarginRatio >= FACE_VALIDATION_THRESHOLDS.framing.minTopMarginRatio &&
    frameMetrics.bottomMarginRatio >=
      FACE_VALIDATION_THRESHOLDS.framing.minBottomMarginRatio &&
    frameMetrics.faceHeightRatio >= FACE_VALIDATION_THRESHOLDS.framing.minFaceHeightRatio &&
    frameMetrics.faceHeightRatio <= FACE_VALIDATION_THRESHOLDS.framing.maxFaceHeightRatio &&
    frameMetrics.faceWidthRatio >= FACE_VALIDATION_THRESHOLDS.framing.minFaceWidthRatio &&
    frameMetrics.faceWidthRatio <= FACE_VALIDATION_THRESHOLDS.framing.maxFaceWidthRatio
  );
}

function getLandmarks(face: FaceFeature): LandmarkSet | null {
  if (
    !face.leftEyePosition ||
    !face.rightEyePosition ||
    !face.noseBasePosition ||
    !face.mouthPosition
  ) {
    return null;
  }

  return {
    leftEye: face.leftEyePosition,
    rightEye: face.rightEyePosition,
    nose: face.noseBasePosition,
    mouth: face.mouthPosition,
  };
}

function getPitchHeuristic(face: FaceFeature): number | null {
  const landmarks = getLandmarks(face);

  if (!landmarks) {
    return null;
  }

  const eyeCenterY = (landmarks.leftEye.y + landmarks.rightEye.y) / 2;
  const mouthY = landmarks.mouth.y;
  const noseY = landmarks.nose.y;
  const verticalSpan = mouthY - eyeCenterY;

  if (verticalSpan <= 0) {
    return null;
  }

  return (noseY - eyeCenterY) / verticalSpan;
}

function buildMetrics(
  result: DetectionResult,
  face: FaceFeature | null,
): ValidationMetrics {
  if (!face) {
    return buildEmptyMetrics(result.faces.length);
  }

  const frameMetrics = getFaceFrameMetricsFromSize(
    result.image.width,
    result.image.height,
    face,
  );
  const yaw = normalizeAngle(face.yawAngle);
  const roll = normalizeAngle(face.rollAngle);
  const pitch = getPitchHeuristic(face);

  return {
    yaw,
    roll,
    pitch,
    leftEyeOpenProbability:
      typeof face.leftEyeOpenProbability === 'number'
        ? face.leftEyeOpenProbability
        : null,
    rightEyeOpenProbability:
      typeof face.rightEyeOpenProbability === 'number'
        ? face.rightEyeOpenProbability
        : null,
    facesDetected: result.faces.length,
    ...frameMetrics,
    fullHeadVisible: hasFullHeadVisible(result, face),
  };
}

function validateFront(metrics: ValidationMetrics): ValidationResult {
  const { yaw, roll } = metrics;

  if (yaw === null || roll === null) {
    return {
      ok: false,
      message: 'Mfumo haujasoma angle ya uso vizuri. Rudia picha ukiwa na mwanga wa kutosha.',
      metrics,
    };
  }

  if (Math.abs(roll) > FACE_VALIDATION_THRESHOLDS.front.maxAbsRoll) {
    return {
      ok: false,
      message: 'Kichwa kimepinda. Shikilia kichwa sawa kabla ya kupiga picha.',
      metrics,
    };
  }

  if (Math.abs(yaw) > FACE_VALIDATION_THRESHOLDS.front.maxAbsYaw) {
    return {
      ok: false,
      message: 'Kwa picha ya kwanza mwanafunzi aangalie moja kwa moja kwenye camera.',
      metrics,
    };
  }

  return { ok: true, message: 'Sawa.', metrics };
}

function validateHorizontalTurn(
  metrics: ValidationMetrics,
  expectedPose: 'left' | 'right',
): ValidationResult {
  const { yaw, roll } = metrics;

  if (yaw === null || roll === null) {
    return {
      ok: false,
      message: 'Mfumo haujasoma upande wa uso vizuri. Rudia picha karibu kidogo na camera.',
      metrics,
    };
  }

  if (Math.abs(roll) > FACE_VALIDATION_THRESHOLDS.side.maxAbsRoll) {
    return {
      ok: false,
      message: 'Usiinamishe kichwa pembeni. Geuza uso tu kushoto au kulia.',
      metrics,
    };
  }

  const threshold = FACE_VALIDATION_THRESHOLDS.side.minAbsYaw;
  const isLeft = yaw <= -threshold;
  const isRight = yaw >= threshold;

  if (expectedPose === 'left' && !isLeft) {
    return {
      ok: false,
      message: 'Kwa slot hii mwanafunzi ageuze uso kushoto kwake zaidi.',
      metrics,
    };
  }

  if (expectedPose === 'right' && !isRight) {
    return {
      ok: false,
      message: 'Kwa slot hii mwanafunzi ageuze uso kulia kwake zaidi.',
      metrics,
    };
  }

  return { ok: true, message: 'Sawa.', metrics };
}

function validateVerticalTurn(
  metrics: ValidationMetrics,
  expectedPose: 'down' | 'up',
): ValidationResult {
  const { pitch, roll, yaw, topMarginRatio, bottomMarginRatio } = metrics;

  if (pitch === null || roll === null || yaw === null) {
    return {
      ok: false,
      message: 'Mfumo haujasoma juu/chini vizuri. Hakikisha uso unaonekana wazi na mwanga unatosha.',
      metrics,
    };
  }

  if (Math.abs(roll) > FACE_VALIDATION_THRESHOLDS.vertical.maxAbsRoll) {
    return {
      ok: false,
      message: 'Kichwa kisipindishwe pembeni wakati wa kuangalia juu au chini.',
      metrics,
    };
  }

  if (Math.abs(yaw) > FACE_VALIDATION_THRESHOLDS.vertical.maxAbsYaw) {
    return {
      ok: false,
      message: 'Kwa picha ya juu/chini mwanafunzi aangalie mbele, asigeuze kushoto au kulia.',
      metrics,
    };
  }

  if (expectedPose === 'down') {
    const meetsPrimaryPitch =
      pitch >= FACE_VALIDATION_THRESHOLDS.vertical.downMinPitch;
    const meetsFallbackDownSignal =
      pitch >= FACE_VALIDATION_THRESHOLDS.vertical.downFallbackMinPitch &&
      topMarginRatio !== null &&
      bottomMarginRatio !== null &&
      bottomMarginRatio <=
        topMarginRatio * FACE_VALIDATION_THRESHOLDS.vertical.downBottomVsTopMarginRatio;

    if (!meetsPrimaryPitch && !meetsFallbackDownSignal) {
      return {
        ok: false,
        message: 'Mwanafunzi bado hajaangalia chini vya kutosha. Shusha uso kidogo zaidi.',
        metrics,
      };
    }

    return { ok: true, message: 'Sawa.', metrics };
  }

  if (expectedPose === 'up') {
    const meetsPrimaryUpSignal =
      pitch <= FACE_VALIDATION_THRESHOLDS.vertical.upMaxPitch;
    const meetsFallbackUpSignal =
      pitch <= FACE_VALIDATION_THRESHOLDS.vertical.upFallbackMaxPitch &&
      topMarginRatio !== null &&
      bottomMarginRatio !== null &&
      topMarginRatio <= bottomMarginRatio * 1.15;

    if (!meetsPrimaryUpSignal && !meetsFallbackUpSignal) {
      return {
        ok: false,
        message: 'Mwanafunzi bado hajaangalia juu vya kutosha. Inua uso kidogo zaidi.',
        metrics,
      };
    }

    return { ok: true, message: 'Sawa.', metrics };
  }

  return { ok: true, message: 'Sawa.', metrics };
}

function hasAcceptableFramingForPose(
  metrics: ValidationMetrics,
  expectedPose: FacePoseId,
): boolean {
  if (
    metrics.horizontalMarginRatio === null ||
    metrics.topMarginRatio === null ||
    metrics.bottomMarginRatio === null ||
    metrics.faceHeightRatio === null ||
    metrics.faceWidthRatio === null
  ) {
    return false;
  }

  let minTopMarginRatio: number = FACE_VALIDATION_THRESHOLDS.framing.minTopMarginRatio;
  let minBottomMarginRatio: number =
    FACE_VALIDATION_THRESHOLDS.framing.minBottomMarginRatio;
  let minFaceHeightRatio: number = FACE_VALIDATION_THRESHOLDS.framing.minFaceHeightRatio;

  if (expectedPose === 'down') {
    minTopMarginRatio = FACE_VALIDATION_THRESHOLDS.vertical.downMinTopMarginRatio;
    minBottomMarginRatio = FACE_VALIDATION_THRESHOLDS.vertical.downMinBottomMarginRatio;
    minFaceHeightRatio = FACE_VALIDATION_THRESHOLDS.vertical.downMinFaceHeightRatio;
  }

  if (expectedPose === 'up') {
    minTopMarginRatio = FACE_VALIDATION_THRESHOLDS.vertical.upMinTopMarginRatio;
    minBottomMarginRatio = FACE_VALIDATION_THRESHOLDS.vertical.upMinBottomMarginRatio;
    minFaceHeightRatio = FACE_VALIDATION_THRESHOLDS.vertical.upMinFaceHeightRatio;
  }

  return (
    metrics.horizontalMarginRatio >=
      FACE_VALIDATION_THRESHOLDS.framing.minHorizontalMarginRatio &&
    metrics.topMarginRatio >= minTopMarginRatio &&
    metrics.bottomMarginRatio >= minBottomMarginRatio &&
    metrics.faceHeightRatio >= minFaceHeightRatio &&
    metrics.faceHeightRatio <= FACE_VALIDATION_THRESHOLDS.framing.maxFaceHeightRatio &&
    metrics.faceWidthRatio >= FACE_VALIDATION_THRESHOLDS.framing.minFaceWidthRatio &&
    metrics.faceWidthRatio <= FACE_VALIDATION_THRESHOLDS.framing.maxFaceWidthRatio
  );
}

function validateEyesClosed(metrics: ValidationMetrics): ValidationResult {
  const { yaw, roll, leftEyeOpenProbability, rightEyeOpenProbability } = metrics;

  if (
    yaw === null ||
    roll === null ||
    leftEyeOpenProbability === null ||
    rightEyeOpenProbability === null
  ) {
    return {
      ok: false,
      message:
        'Mfumo haujasoma macho vizuri. Angalia mbele, kaa kwenye mwanga mzuri, kisha fumba macho.',
      metrics,
    };
  }

  if (Math.abs(yaw) > FACE_VALIDATION_THRESHOLDS.eyesClosed.maxAbsYaw) {
    return {
      ok: false,
      message: 'Kwa picha ya macho yaliyofumba mwanafunzi aangalie mbele kwenye camera.',
      metrics,
    };
  }

  if (Math.abs(roll) > FACE_VALIDATION_THRESHOLDS.eyesClosed.maxAbsRoll) {
    return {
      ok: false,
      message: 'Kichwa kimepinda. Shikilia kichwa sawa kabla ya kufumba macho.',
      metrics,
    };
  }

  if (
    leftEyeOpenProbability >
      FACE_VALIDATION_THRESHOLDS.eyesClosed.maxEyeOpenProbability ||
    rightEyeOpenProbability >
      FACE_VALIDATION_THRESHOLDS.eyesClosed.maxEyeOpenProbability
  ) {
    return {
      ok: false,
      message: 'Fumba macho yote mawili vizuri ndipo picha ihifadhiwe.',
      metrics,
    };
  }

  return { ok: true, message: 'Sawa.', metrics };
}

export function validateFaceForPose(
  result: DetectionResult,
  expectedPose: FacePoseId,
): ValidationResult {
  const face = result.faces[0] ?? null;
  const metrics = buildMetrics(result, face);

  return validateMetricsForPose(metrics, expectedPose);
}

export function validateMetricsForPose(
  metrics: ValidationMetrics,
  expectedPose: FacePoseId,
): ValidationResult {
  if (metrics.facesDetected === 0) {
    return {
      ok: false,
      message: 'Hakuna uso uliogunduliwa. Weka uso ndani ya guide na ujaribu tena.',
      metrics,
    };
  }

  if (metrics.facesDetected > 1) {
    return {
      ok: false,
      message: 'Mfumo unahitaji uso mmoja tu kwenye frame.',
      metrics,
    };
  }

  if (!hasAcceptableFramingForPose(metrics, expectedPose)) {
    return {
      ok: false,
      message:
        'Kichwa hakionekani chote vizuri. Rudia picha ukiweka uso mzima ndani ya frame bila kukatwa.',
      metrics,
    };
  }

  if (expectedPose === 'front') {
    return validateFront(metrics);
  }

  if (expectedPose === 'left' || expectedPose === 'right') {
    return validateHorizontalTurn(metrics, expectedPose);
  }

  if (expectedPose === 'eyesClosed') {
    return validateEyesClosed(metrics);
  }

  return validateVerticalTurn(metrics, expectedPose);
}

export function getCalibrationGuide(pose: FacePoseId): string {
  if (pose === 'front') {
    return `Target: |yaw| <= ${FACE_VALIDATION_THRESHOLDS.front.maxAbsYaw}, |roll| <= ${FACE_VALIDATION_THRESHOLDS.front.maxAbsRoll}`;
  }

  if (pose === 'left' || pose === 'right') {
    return `Target: |yaw| >= ${FACE_VALIDATION_THRESHOLDS.side.minAbsYaw}, |roll| <= ${FACE_VALIDATION_THRESHOLDS.side.maxAbsRoll}`;
  }

  if (pose === 'down') {
    return `Target: pitch >= ${FACE_VALIDATION_THRESHOLDS.vertical.downMinPitch}, |yaw| <= ${FACE_VALIDATION_THRESHOLDS.vertical.maxAbsYaw}`;
  }

  return `Target: pitch <= ${FACE_VALIDATION_THRESHOLDS.vertical.upMaxPitch}, |yaw| <= ${FACE_VALIDATION_THRESHOLDS.vertical.maxAbsYaw}`;
}

export function buildLiveMetrics(
  face: FaceFeature | null,
  facesDetected: number,
  frameWidth: number,
  frameHeight: number,
): ValidationMetrics {
  if (!face || frameWidth <= 0 || frameHeight <= 0) {
    return buildEmptyMetrics(facesDetected);
  }

  const frameMetrics = getFaceFrameMetricsFromSize(frameWidth, frameHeight, face);

  return {
    yaw: normalizeAngle(face.yawAngle),
    roll: normalizeAngle(face.rollAngle),
    pitch: getPitchHeuristic(face),
    leftEyeOpenProbability:
      typeof face.leftEyeOpenProbability === 'number'
        ? face.leftEyeOpenProbability
        : null,
    rightEyeOpenProbability:
      typeof face.rightEyeOpenProbability === 'number'
        ? face.rightEyeOpenProbability
        : null,
    facesDetected,
    ...frameMetrics,
    fullHeadVisible:
      frameMetrics.horizontalMarginRatio >=
        FACE_VALIDATION_THRESHOLDS.framing.minHorizontalMarginRatio &&
      frameMetrics.topMarginRatio >= FACE_VALIDATION_THRESHOLDS.framing.minTopMarginRatio &&
      frameMetrics.bottomMarginRatio >=
        FACE_VALIDATION_THRESHOLDS.framing.minBottomMarginRatio &&
      frameMetrics.faceHeightRatio >= FACE_VALIDATION_THRESHOLDS.framing.minFaceHeightRatio &&
      frameMetrics.faceHeightRatio <= FACE_VALIDATION_THRESHOLDS.framing.maxFaceHeightRatio &&
      frameMetrics.faceWidthRatio >= FACE_VALIDATION_THRESHOLDS.framing.minFaceWidthRatio &&
      frameMetrics.faceWidthRatio <= FACE_VALIDATION_THRESHOLDS.framing.maxFaceWidthRatio,
  };
}

export function inferHeadDirection(metrics: ValidationMetrics | null): string {
  if (!metrics || metrics.facesDetected === 0) {
    return 'Hakuna uso';
  }

  if (metrics.facesDetected > 1) {
    return 'Watu wengi';
  }

  if (!metrics.fullHeadVisible) {
    return 'Uso nje ya frame';
  }

  if (
    metrics.leftEyeOpenProbability !== null &&
    metrics.rightEyeOpenProbability !== null &&
    metrics.leftEyeOpenProbability <=
      FACE_VALIDATION_THRESHOLDS.eyesClosed.maxEyeOpenProbability &&
    metrics.rightEyeOpenProbability <=
      FACE_VALIDATION_THRESHOLDS.eyesClosed.maxEyeOpenProbability
  ) {
    return 'Macho yamefumba';
  }

  if (metrics.pitch !== null) {
    if (metrics.pitch >= FACE_VALIDATION_THRESHOLDS.vertical.downMinPitch) {
      return 'Anaangalia chini';
    }

    if (metrics.pitch <= FACE_VALIDATION_THRESHOLDS.vertical.upMaxPitch) {
      return 'Anaangalia juu';
    }
  }

  if (metrics.yaw !== null) {
    if (metrics.yaw <= -FACE_VALIDATION_THRESHOLDS.side.minAbsYaw) {
      return 'Anaangalia kushoto';
    }

    if (metrics.yaw >= FACE_VALIDATION_THRESHOLDS.side.minAbsYaw) {
      return 'Anaangalia kulia';
    }
  }

  if (
    metrics.yaw !== null &&
    metrics.roll !== null &&
    Math.abs(metrics.yaw) <= FACE_VALIDATION_THRESHOLDS.front.maxAbsYaw &&
    Math.abs(metrics.roll) <= FACE_VALIDATION_THRESHOLDS.front.maxAbsRoll
  ) {
    return 'Anaangalia mbele';
  }

  return 'Direction haijathibitika';
}
