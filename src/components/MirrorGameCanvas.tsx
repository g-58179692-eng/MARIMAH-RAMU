import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Camera, CameraOff, Eye, Hand, MousePointerClick, Sparkles } from 'lucide-react';
import { BasketOption, GameState, Language } from '../types/game';
import { soundFx } from '../utils/sound';

interface Landmark {
  x: number;
  y: number;
  z?: number;
}

interface MediaPipeHandsResults {
  multiHandLandmarks?: Landmark[][];
}

interface MediaPipeFaceResults {
  multiFaceLandmarks?: Landmark[][];
}

declare global {
  interface Window {
    Hands?: new (config: { locateFile: (file: string) => string }) => {
      setOptions: (opts: Record<string, unknown>) => void;
      onResults: (cb: (res: MediaPipeHandsResults) => void) => void;
      send: (input: { image: HTMLVideoElement }) => Promise<void>;
      close: () => Promise<void>;
    };
    FaceMesh?: new (config: { locateFile: (file: string) => string }) => {
      setOptions: (opts: Record<string, unknown>) => void;
      onResults: (cb: (res: MediaPipeFaceResults) => void) => void;
      send: (input: { image: HTMLVideoElement }) => Promise<void>;
      close: () => Promise<void>;
    };
  }
}

const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const FACE_OVAL_INDICES = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
  397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
  172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10,
];

const LEFT_EYE_INDICES = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246, 33];
const RIGHT_EYE_INDICES = [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398, 362];
const LIPS_OUTER_INDICES = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185, 61];

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface MirrorGameCanvasProps {
  gameState: GameState;
  baskets: BasketOption[];
  questionKey: string;
  streak: number;
  studentName: string;
  language: Language;
  onBasketHit: (option: BasketOption, method: 'gesture' | 'pointer' | 'keyboard') => void;
  onTrackingTelemetry?: (telemetry: {
    cameraActive: boolean;
    handDetected: boolean;
    faceDetected: boolean;
    handVelocity: number;
    aimedIndex: number | null;
  }) => void;
}

export const MirrorGameCanvas: React.FC<MirrorGameCanvasProps> = ({
  gameState,
  baskets,
  questionKey,
  streak,
  studentName,
  language,
  onBasketHit,
  onTrackingTelemetry,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [showFaceOverlay, setShowFaceOverlay] = useState(true);
  const [showHandOverlay, setShowHandOverlay] = useState(true);
  const [trackingStatus, setTrackingStatus] = useState<{
    hand: boolean;
    face: boolean;
    aimedIdx: number | null;
  }>({ hand: false, face: false, aimedIdx: null });

  // Mutable refs for 60fps loop without React re-render overhead
  const latestHandsRef = useRef<Landmark[][]>([]);
  const latestFaceRef = useRef<Landmark[][]>([]);
  const handsInstanceRef = useRef<InstanceType<NonNullable<Window['Hands']>> | null>(null);
  const faceInstanceRef = useRef<InstanceType<NonNullable<Window['FaceMesh']>> | null>(null);
  const inferBusyRef = useRef(false);

  const showFaceRef = useRef(showFaceOverlay);
  const showHandRef = useRef(showHandOverlay);
  const gameStateRef = useRef(gameState);
  const basketsRef = useRef(baskets);
  const streakRef = useRef(streak);
  const studentNameRef = useRef(studentName);
  const onBasketHitRef = useRef(onBasketHit);
  const onTelemetryRef = useRef(onTrackingTelemetry);

  useEffect(() => {
    showFaceRef.current = showFaceOverlay;
  }, [showFaceOverlay]);
  useEffect(() => {
    showHandRef.current = showHandOverlay;
  }, [showHandOverlay]);
  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);
  useEffect(() => {
    basketsRef.current = baskets;
  }, [baskets]);
  useEffect(() => {
    streakRef.current = streak;
  }, [streak]);
  useEffect(() => {
    studentNameRef.current = studentName;
  }, [studentName]);
  useEffect(() => {
    onBasketHitRef.current = onBasketHit;
  }, [onBasketHit]);
  useEffect(() => {
    onTelemetryRef.current = onTrackingTelemetry;
  }, [onTrackingTelemetry]);

  // Physics & Ball State Refs
  const ballRef = useRef({
    x: 480,
    y: 440,
    vx: 0,
    vy: 0,
    radius: 26,
    rotation: 0,
    state: 'READY' as 'READY' | 'HELD' | 'FLYING' | 'LOCKED',
    targetIdx: 1 as number,
    method: 'gesture' as 'gesture' | 'pointer' | 'keyboard',
    scoredThisQuestion: false,
  });

  const handHistoryRef = useRef<{ x: number; y: number; t: number; wasClosed: boolean }[]>([]);
  const lastThrowTimeRef = useRef(0);
  const netShakeRef = useRef<[number, number, number]>([0, 0, 0]);
  const basketFlashRef = useRef<{ idx: number; color: string; life: number } | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const floatingTextsRef = useRef<FloatingText[]>([]);
  const pointerDragRef = useRef<{ active: boolean; x: number; y: number; startX: number; startY: number }>({
    active: false,
    x: 480,
    y: 440,
    startX: 480,
    startY: 440,
  });

  // Reset ball cleanly whenever question changes
  useEffect(() => {
    const canvas = canvasRef.current;
    const w = canvas ? canvas.width : 960;
    const h = canvas ? canvas.height : 540;
    ballRef.current = {
      x: w * 0.5,
      y: h * 0.82,
      vx: 0,
      vy: 0,
      radius: 26,
      rotation: 0,
      state: 'READY',
      targetIdx: 1,
      method: 'gesture',
      scoredThisQuestion: false,
    };
  }, [questionKey]);

  const getBasketCenters = (w: number, h: number) => {
    const y = h * 0.22;
    return [
      { x: w * 0.2, y },
      { x: w * 0.5, y },
      { x: w * 0.8, y },
    ];
  };

  const spawnConfetti = (x: number, y: number, isCorrect: boolean) => {
    const colors = isCorrect
      ? ['#10b981', '#f59e0b', '#0ea5e9', '#fbbf24', '#34d399']
      : ['#ef4444', '#f97316', '#94a3b8'];
    const count = isCorrect ? 34 : 12;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = isCorrect ? 3 + Math.random() * 6 : 2 + Math.random() * 3;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (isCorrect ? 3 : 1),
        color: colors[i % colors.length],
        size: isCorrect ? 5 + Math.random() * 5 : 4,
        life: 1,
        maxLife: 1,
      });
    }
  };

  const launchBallToBasket = useCallback(
    (basketIndex: number, method: 'gesture' | 'pointer' | 'keyboard', originX?: number, originY?: number) => {
      const canvas = canvasRef.current;
      if (!canvas || gameStateRef.current !== 'PLAYING') return;
      const ball = ballRef.current;
      if (ball.state === 'FLYING' || ball.scoredThisQuestion) return;

      const w = canvas.width;
      const h = canvas.height;
      const startX = originX ?? ball.x;
      const startY = originY ?? ball.y;
      const centers = getBasketCenters(w, h);
      const target = centers[Math.max(0, Math.min(2, basketIndex))];

      // Compute exact ballistic trajectory so the ball arcs cleanly above the rim and drops through!
      const gravity = 0.52;
      const flightFrames = 34;
      const dx = target.x - startX;
      const dy = target.y - 8 - startY;
      const vx = dx / flightFrames;
      const vy = (dy - 0.5 * gravity * flightFrames * flightFrames) / flightFrames;

      ball.x = startX;
      ball.y = startY;
      ball.vx = vx;
      ball.vy = vy;
      ball.state = 'FLYING';
      ball.targetIdx = basketIndex;
      ball.method = method;
      lastThrowTimeRef.current = performance.now();
      soundFx.playThrow();
    },
    []
  );

  // Keyboard shortcuts 1 / 2 / 3 for instant accessibility
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (gameStateRef.current !== 'PLAYING') return;
      if (document.activeElement?.tagName === 'INPUT') return;
      if (e.key === '1') launchBallToBasket(0, 'keyboard');
      if (e.key === '2') launchBallToBasket(1, 'keyboard');
      if (e.key === '3') launchBallToBasket(2, 'keyboard');
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [launchBallToBasket]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    latestHandsRef.current = [];
    latestFaceRef.current = [];
    setCameraActive(false);
    setCameraLoading(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setCameraLoading(true);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera API is not supported in this browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 960 }, height: { ideal: 540 }, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;

      const video = videoRef.current;
      if (!video) throw new Error('Video element unavailable.');
      video.srcObject = stream;
      await video.play();

      // Initialize Google MediaPipe Hands & FaceMesh from CDN globals
      if (window.Hands && !handsInstanceRef.current) {
        const hands = new window.Hands({
          locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
        });
        hands.setOptions({
          maxNumHands: 1,
          modelComplexity: 1,
          minDetectionConfidence: 0.6,
          minTrackingConfidence: 0.6,
        });
        hands.onResults((results: MediaPipeHandsResults) => {
          latestHandsRef.current = results.multiHandLandmarks || [];
        });
        handsInstanceRef.current = hands;
      }

      if (window.FaceMesh && !faceInstanceRef.current) {
        const faceMesh = new window.FaceMesh({
          locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`,
        });
        faceMesh.setOptions({
          maxNumFaces: 1,
          refineLandmarks: false,
          minDetectionConfidence: 0.55,
          minTrackingConfidence: 0.55,
        });
        faceMesh.onResults((results: MediaPipeFaceResults) => {
          latestFaceRef.current = results.multiFaceLandmarks || [];
        });
        faceInstanceRef.current = faceMesh;
      }

      setCameraActive(true);
      setCameraLoading(false);
    } catch (err) {
      stopCamera();
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to access webcam. You can still play using mouse or keyboard 1-2-3.';
      setCameraError(message);
    }
  }, [stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Main 60fps Canvas Render & MediaPipe Tracking Loop
  useEffect(() => {
    let rafId = 0;
    let lastTelemetryPush = 0;

    const drawFaceMesh = (ctx: CanvasRenderingContext2D, landmarks: Landmark[], w: number, h: number) => {
      const drawLoop = (indices: number[], strokeStyle: string, lineWidth: number) => {
        ctx.beginPath();
        indices.forEach((idx, i) => {
          const lm = landmarks[idx];
          if (!lm) return;
          const x = (1 - lm.x) * w;
          const y = lm.y * h;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      };

      drawLoop(FACE_OVAL_INDICES, 'rgba(56, 189, 248, 0.72)', 2);
      drawLoop(LEFT_EYE_INDICES, 'rgba(16, 185, 129, 0.85)', 1.8);
      drawLoop(RIGHT_EYE_INDICES, 'rgba(16, 185, 129, 0.85)', 1.8);
      drawLoop(LIPS_OUTER_INDICES, 'rgba(251, 191, 36, 0.8)', 1.8);

      // Draw motivational tag above forehead (landmark 10)
      const forehead = landmarks[10];
      if (forehead) {
        const fx = (1 - forehead.x) * w;
        const fy = Math.max(48, forehead.y * h - 28);
        const label =
          streakRef.current >= 2
            ? `${studentNameRef.current || 'Player'} · ${streakRef.current}x Streak`
            : studentNameRef.current || 'Player';
        ctx.font = '600 13px "Outfit", sans-serif';
        const metrics = ctx.measureText(label);
        const boxW = metrics.width + 20;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.beginPath();
        ctx.roundRect(fx - boxW / 2, fy - 14, boxW, 24, 6);
        ctx.fill();
        ctx.fillStyle = streakRef.current >= 2 ? '#fbbf24' : '#f8fafc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, fx, fy - 2);
      }
    };

    const drawHandSkeleton = (ctx: CanvasRenderingContext2D, landmarks: Landmark[], w: number, h: number) => {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2.5;
      for (const [a, b] of HAND_CONNECTIONS) {
        const lmA = landmarks[a];
        const lmB = landmarks[b];
        if (!lmA || !lmB) continue;
        ctx.beginPath();
        ctx.moveTo((1 - lmA.x) * w, lmA.y * h);
        ctx.lineTo((1 - lmB.x) * w, lmB.y * h);
        ctx.stroke();
      }
      landmarks.forEach((lm, idx) => {
        const x = (1 - lm.x) * w;
        const y = lm.y * h;
        const isTip = idx === 4 || idx === 8 || idx === 12 || idx === 16 || idx === 20;
        ctx.beginPath();
        ctx.arc(x, y, isTip ? 5 : 3.2, 0, Math.PI * 2);
        ctx.fillStyle = isTip ? '#f59e0b' : '#38bdf8';
        ctx.fill();
      });
    };

    const drawCourtBackground = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.6, '#1e293b');
      grad.addColorStop(1, '#334155');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle court floor perspective lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.72);
      ctx.lineTo(w, h * 0.72);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.85, 130, Math.PI, 0);
      ctx.stroke();
    };

    const drawBasket = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      option: BasketOption,
      index: number,
      isAimed: boolean,
      shake: number
    ) => {
      const boardW = 205;
      const boardH = 74;
      const shakeOffset = Math.sin(shake * 1.8) * shake * 4;

      ctx.save();
      ctx.translate(cx + shakeOffset, cy);

      // Backboard
      ctx.fillStyle = isAimed ? 'rgba(255, 255, 255, 0.98)' : 'rgba(255, 255, 255, 0.92)';
      ctx.strokeStyle = isAimed ? '#f59e0b' : '#cbd5e1';
      ctx.lineWidth = isAimed ? 4 : 2;
      ctx.beginPath();
      ctx.roundRect(-boardW / 2, -boardH - 8, boardW, boardH, 12);
      ctx.fill();
      ctx.stroke();

      // Flash feedback border on score/miss
      const flash = basketFlashRef.current;
      if (flash && flash.idx === index && flash.life > 0) {
        ctx.strokeStyle = flash.color;
        ctx.lineWidth = 5;
        ctx.stroke();
      }

      // Option Letter Badge (A / B / C)
      const badgeColors = ['#0284c7', '#059669', '#d97706'];
      ctx.fillStyle = badgeColors[index % 3];
      ctx.beginPath();
      ctx.roundRect(-boardW / 2 + 10, -boardH + 4, 28, 28, 6);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 15px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(option.letter, -boardW / 2 + 24, -boardH + 18);

      // Occupation Title on Backboard
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 19px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(option.label, 12, -boardH / 2 - 4, boardW - 54);

      // Aim Indicator text below title if aimed
      if (isAimed && gameStateRef.current === 'PLAYING') {
        ctx.fillStyle = '#d97706';
        ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('TARGETED', 12, -18);
      }

      // Hoop Rim
      const rimRadiusX = 46;
      ctx.strokeStyle = isAimed ? '#f59e0b' : '#ea580c';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(0, 0, rimRadiusX, 11, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Swaying Mesh Net
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 2;
      const netBottomY = 44;
      const sway = Math.sin(shake * 2.2) * shake * 8;
      for (let i = -3; i <= 3; i++) {
        const topX = (i / 3) * (rimRadiusX - 6);
        const botX = (i / 3) * (rimRadiusX * 0.52) + sway;
        ctx.beginPath();
        ctx.moveTo(topX, 4);
        ctx.lineTo(botX, netBottomY);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-rimRadiusX + 10, 18);
      ctx.lineTo(rimRadiusX - 10 + sway * 0.4, 18);
      ctx.moveTo(-rimRadiusX * 0.72, 32);
      ctx.lineTo(rimRadiusX * 0.72 + sway * 0.7, 32);
      ctx.stroke();

      ctx.restore();
    };

    const drawBasketball = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, held: boolean) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);

      if (held) {
        ctx.beginPath();
        ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      grad.addColorStop(0, '#fb923c');
      grad.addColorStop(0.7, '#ea580c');
      grad.addColorStop(1, '#9a3412');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#431407';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      // Basketball seams
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(r, 0);
      ctx.moveTo(0, -r);
      ctx.lineTo(0, r);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(-r * 0.62, 0, r * 0.65, -0.95, 0.95);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.62, 0, r * 0.65, Math.PI - 0.95, Math.PI + 0.95);
      ctx.stroke();

      ctx.restore();
    };

    const drawAimTrajectory = (
      ctx: CanvasRenderingContext2D,
      startX: number,
      startY: number,
      targetX: number,
      targetY: number
    ) => {
      const gravity = 0.52;
      const flightFrames = 34;
      const vx = (targetX - startX) / flightFrames;
      const vy = (targetY - 8 - startY - 0.5 * gravity * flightFrames * flightFrames) / flightFrames;

      ctx.save();
      for (let t = 3; t < flightFrames; t += 3) {
        const px = startX + vx * t;
        const py = startY + vy * t + 0.5 * gravity * t * t;
        ctx.beginPath();
        ctx.arc(px, py, 4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
        ctx.fill();
      }
      ctx.restore();
    };

    const step = async (now: number) => {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(step);
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(step);
        return;
      }

      const w = canvas.width;
      const h = canvas.height;

      // 1. Trigger sequenced MediaPipe inference when camera is active
      if (cameraActive && video && video.readyState >= 2 && !inferBusyRef.current) {
        inferBusyRef.current = true;
        Promise.resolve()
          .then(async () => {
            if (handsInstanceRef.current && showHandRef.current) {
              await handsInstanceRef.current.send({ image: video });
            } else if (!showHandRef.current) {
              latestHandsRef.current = [];
            }
            if (faceInstanceRef.current && showFaceRef.current) {
              await faceInstanceRef.current.send({ image: video });
            } else if (!showFaceRef.current) {
              latestFaceRef.current = [];
            }
          })
          .catch(() => {})
          .finally(() => {
            inferBusyRef.current = false;
          });
      }

      // 2. Render Mirrored Video or Court Background
      if (cameraActive && video && video.readyState >= 2) {
        ctx.save();
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, 0, 0, w, h);
        ctx.restore();

        // Top scrim for basket legibility
        const topScrim = ctx.createLinearGradient(0, 0, 0, h * 0.4);
        topScrim.addColorStop(0, 'rgba(15, 23, 42, 0.62)');
        topScrim.addColorStop(1, 'rgba(15, 23, 42, 0)');
        ctx.fillStyle = topScrim;
        ctx.fillRect(0, 0, w, h * 0.4);
      } else {
        drawCourtBackground(ctx, w, h);
      }

      // 3. Draw Face Mesh Overlay
      const faces = latestFaceRef.current;
      if (cameraActive && showFaceRef.current && faces.length > 0) {
        drawFaceMesh(ctx, faces[0], w, h);
      }

      // 4. Process Hand Landmarks & Gesture Recognition
      const hands = latestHandsRef.current;
      let aimedIndex: number | null = null;
      let handVelocity = 0;

      if (cameraActive && showHandRef.current && hands.length > 0) {
        const hand = hands[0];
        drawHandSkeleton(ctx, hand, w, h);

        // Palm center mirrored
        const palmIds = [0, 5, 9, 13, 17];
        const normX = 1 - palmIds.reduce((acc, id) => acc + hand[id].x, 0) / palmIds.length;
        const normY = palmIds.reduce((acc, id) => acc + hand[id].y, 0) / palmIds.length;
        const palmX = normX * w;
        const palmY = normY * h;

        // Detect pinch or closed fist
        const thumbTip = hand[4];
        const indexTip = hand[8];
        const pinchDist = Math.hypot((1 - thumbTip.x) - (1 - indexTip.x), thumbTip.y - indexTip.y);
        const isFist = hand[8].y > hand[6].y && hand[12].y > hand[10].y;
        const isClosed = pinchDist < 0.065 || isFist;

        const hist = handHistoryRef.current;
        hist.push({ x: normX, y: normY, t: now, wasClosed: isClosed });
        if (hist.length > 6) hist.shift();

        let vy = 0;
        let vx = 0;
        if (hist.length >= 3) {
          const prev = hist[hist.length - 3];
          vx = (normX - prev.x) / 2;
          vy = (normY - prev.y) / 2;
          handVelocity = Math.hypot(vx, vy);
        }

        // Aimed basket based on mirrored X + slight horizontal flick bias
        const projectedNormX = Math.max(0.05, Math.min(0.95, normX + vx * 2.5));
        aimedIndex = projectedNormX < 0.36 ? 0 : projectedNormX > 0.64 ? 2 : 1;

        const ball = ballRef.current;
        if (gameStateRef.current === 'PLAYING' && !ball.scoredThisQuestion) {
          if (ball.state === 'READY') {
            ball.state = 'HELD';
            soundFx.playGrab();
          }
          if (ball.state === 'HELD') {
            ball.x += (palmX - ball.x) * 0.45;
            ball.y += (palmY - ball.y) * 0.45;
            ball.targetIdx = aimedIndex;

            const canThrow = now - lastThrowTimeRef.current > 650;
            const upwardFlick = vy < -0.021 && normY < 0.8;
            const prevClosed = hist.length >= 2 ? hist[hist.length - 2].wasClosed : false;
            const releaseThrow = prevClosed && !isClosed && normY < 0.72;

            if (canThrow && (upwardFlick || releaseThrow)) {
              launchBallToBasket(aimedIndex, 'gesture', ball.x, ball.y);
            }
          }
        }
      } else if (pointerDragRef.current.active && gameStateRef.current === 'PLAYING') {
        const px = pointerDragRef.current.x;
        const normX = px / w;
        aimedIndex = normX < 0.36 ? 0 : normX > 0.64 ? 2 : 1;
        ballRef.current.targetIdx = aimedIndex;
      }

      // 5. Update & Draw Baskets
      const centers = getBasketCenters(w, h);
      const currentBaskets = basketsRef.current;
      currentBaskets.forEach((opt, idx) => {
        if (netShakeRef.current[idx] > 0.01) {
          netShakeRef.current[idx] *= 0.92;
        } else {
          netShakeRef.current[idx] = 0;
        }
        const isAimed =
          gameStateRef.current === 'PLAYING' &&
          (aimedIndex === idx || (ballRef.current.state === 'HELD' && ballRef.current.targetIdx === idx));
        drawBasket(ctx, centers[idx].x, centers[idx].y, opt, idx, isAimed, netShakeRef.current[idx]);
      });

      if (basketFlashRef.current) {
        basketFlashRef.current.life -= 0.03;
        if (basketFlashRef.current.life <= 0) basketFlashRef.current = null;
      }

      // 6. Draw Aim Trajectory & Ball Physics
      const ball = ballRef.current;
      if (gameStateRef.current === 'PLAYING') {
        if (ball.state === 'HELD') {
          const targetCenter = centers[ball.targetIdx];
          drawAimTrajectory(ctx, ball.x, ball.y, targetCenter.x, targetCenter.y);
        } else if (ball.state === 'FLYING') {
          ball.x += ball.vx;
          ball.y += ball.vy;
          ball.vy += 0.52; // gravity
          ball.rotation += ball.vx * 0.04;

          // Check basket rim collision while descending
          const targetCenter = centers[ball.targetIdx];
          if (ball.vy > 0 && Math.abs(ball.x - targetCenter.x) < 48 && Math.abs(ball.y - targetCenter.y) < 28) {
            const chosenOption = currentBaskets[ball.targetIdx];
            ball.scoredThisQuestion = true;
            ball.state = 'LOCKED';
            netShakeRef.current[ball.targetIdx] = 1.6;
            spawnConfetti(targetCenter.x, targetCenter.y + 12, chosenOption.isCorrect);
            basketFlashRef.current = {
              idx: ball.targetIdx,
              color: chosenOption.isCorrect ? '#10b981' : '#ef4444',
              life: 1,
            };
            floatingTextsRef.current.push({
              x: targetCenter.x,
              y: targetCenter.y + 42,
              text: chosenOption.isCorrect ? 'SWISH!' : 'MISSED!',
              color: chosenOption.isCorrect ? '#34d399' : '#f87171',
              life: 1,
            });
            onBasketHitRef.current(chosenOption, ball.method);
          } else if (ball.y > h + 50 || ball.x < -50 || ball.x > w + 50) {
            ball.state = 'READY';
            ball.x = w * 0.5;
            ball.y = h * 0.82;
            ball.vx = 0;
            ball.vy = 0;
          }
        }

        drawBasketball(ctx, ball.x, ball.y, ball.radius, ball.rotation, ball.state === 'HELD');
      }

      // 7. Particles & Floating Score Popups
      particlesRef.current = particlesRef.current.filter((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.18;
        p.life -= 0.025;
        if (p.life <= 0) return false;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        ctx.globalAlpha = 1;
        return true;
      });

      floatingTextsRef.current = floatingTextsRef.current.filter((ft) => {
        ft.y -= 1.2;
        ft.life -= 0.022;
        if (ft.life <= 0) return false;
        ctx.save();
        ctx.globalAlpha = Math.max(0, ft.life);
        ctx.font = '800 24px "Outfit", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
        return true;
      });

      // Throttled React UI telemetry sync (~10Hz)
      if (now - lastTelemetryPush > 110) {
        lastTelemetryPush = now;
        const handDetected = cameraActive && hands.length > 0;
        const faceDetected = cameraActive && faces.length > 0;
        setTrackingStatus({ hand: handDetected, face: faceDetected, aimedIdx: aimedIndex });
        onTelemetryRef.current?.({
          cameraActive,
          handDetected,
          faceDetected,
          handVelocity,
          aimedIndex,
        });
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [cameraActive, launchBallToBasket]);

  // Mouse / Touch interaction on the canvas
  const getCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 480, y: 400 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (gameState !== 'PLAYING') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { x, y } = getCanvasCoords(e.clientX, e.clientY);

    // Check if user clicked directly on one of the 3 Baskets
    const centers = getBasketCenters(canvas.width, canvas.height);
    for (let i = 0; i < centers.length; i++) {
      if (Math.abs(x - centers[i].x) < 110 && y < centers[i].y + 55) {
        launchBallToBasket(i, 'pointer');
        return;
      }
    }

    // Otherwise grab the ball to aim & flick
    const ball = ballRef.current;
    if (ball.state === 'READY' || ball.state === 'HELD') {
      ball.state = 'HELD';
      ball.x = x;
      ball.y = y;
      pointerDragRef.current = { active: true, x, y, startX: x, startY: y };
      soundFx.playGrab();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointerDragRef.current.active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { x, y } = getCanvasCoords(e.clientX, e.clientY);
    pointerDragRef.current.x = x;
    pointerDragRef.current.y = y;
    ballRef.current.x = x;
    ballRef.current.y = y;
    const normX = x / canvas.width;
    ballRef.current.targetIdx = normX < 0.36 ? 0 : normX > 0.64 ? 2 : 1;
  };

  const handlePointerUp = () => {
    if (!pointerDragRef.current.active) return;
    pointerDragRef.current.active = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ball = ballRef.current;
    if (ball.state === 'HELD') {
      const draggedUp = pointerDragRef.current.startY - pointerDragRef.current.y > 24;
      if (draggedUp || pointerDragRef.current.y < canvas.height * 0.72) {
        launchBallToBasket(ball.targetIdx, 'pointer', ball.x, ball.y);
      } else {
        ball.state = 'READY';
        ball.x = canvas.width * 0.5;
        ball.y = canvas.height * 0.82;
      }
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Mirror Header Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50/70">
        <div className="flex items-center gap-3 text-sm">
          <span className="font-display font-semibold text-slate-900">
            {language === 'bm' ? 'Cermin Penjejak Tangan & Wajah' : 'Live Hand & Face Tracking Mirror'}
          </span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="text-xs text-slate-600 tabular-nums">
            {cameraActive
              ? `${trackingStatus.hand ? 'Hand Tracked' : 'Show Hand'} · ${trackingStatus.face ? 'Face Tracked' : 'Center Face'}`
              : 'Mouse / Keyboard Ready'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHandOverlay((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              showHandOverlay
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
            <span>Hand Mesh</span>
          </button>
          <button
            type="button"
            onClick={() => setShowFaceOverlay((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              showFaceOverlay
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Face Mesh</span>
          </button>
          <button
            type="button"
            onClick={cameraActive ? stopCamera : startCamera}
            disabled={cameraLoading}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              cameraActive
                ? 'bg-rose-600 text-white hover:bg-rose-700'
                : 'bg-emerald-600 text-white hover:bg-emerald-700'
            } disabled:opacity-60`}
          >
            {cameraActive ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
            <span>
              {cameraLoading
                ? 'Starting...'
                : cameraActive
                ? language === 'bm'
                  ? 'Jeda Kamera'
                  : 'Pause Camera'
                : language === 'bm'
                ? 'Aktifkan Cermin'
                : 'Enable Mirror Camera'}
            </span>
          </button>
        </div>
      </div>

      {/* Camera permission or error message */}
      {cameraError && (
        <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-4">
          <span>{cameraError}</span>
          <button
            type="button"
            onClick={() => setCameraError(null)}
            className="text-amber-700 font-semibold hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Mirror & Basketball Arena Canvas */}
      <div className="relative bg-slate-900 aspect-video w-full">
        <video ref={videoRef} className="hidden" playsInline muted />
        <canvas
          ref={canvasRef}
          width={960}
          height={540}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="w-full h-full block cursor-pointer touch-none"
        />

        {/* Quick-Click Fallback Buttons overlaid cleanly at bottom when camera is off */}
        {gameState === 'PLAYING' && !cameraActive && (
          <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            <div className="px-3 py-1.5 rounded-lg bg-slate-900/80 text-slate-100 text-xs flex items-center gap-2 pointer-events-auto">
              <MousePointerClick className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {language === 'bm'
                  ? 'Klik bakul A/B/C, seret bola ke atas, atau tekan kekunci 1, 2, 3'
                  : 'Click a basket, drag & flick ball, or press keys 1, 2, 3'}
              </span>
            </div>
            <div className="flex items-center gap-2 pointer-events-auto">
              {baskets.map((b, idx) => (
                <button
                  key={b.letter}
                  type="button"
                  onClick={() => launchBallToBasket(idx, 'pointer')}
                  className="px-3 py-1.5 rounded-lg bg-white/95 hover:bg-amber-50 text-slate-900 text-xs font-semibold border border-slate-200 shadow-sm transition-colors whitespace-nowrap"
                >
                  Throw {b.letter}: {b.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {gameState === 'PLAYING' && cameraActive && (
          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between pointer-events-none">
            <div className="px-3 py-1.5 rounded-lg bg-slate-900/75 text-slate-100 text-xs flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                {language === 'bm'
                  ? 'Angkat tangan untuk pegang bola · Hala ke Bakul A/B/C · Hayun ke atas untuk membaling'
                  : 'Raise hand to hold ball · Aim left/center/right · Flick upward or open pinch to throw'}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
