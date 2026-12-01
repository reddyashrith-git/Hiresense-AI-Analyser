/**
 * analysis.js - Client-side analysis using MediaPipe Face Mesh.
 * STRICT analysis: silence detection, filler word counting, answer validation.
 */

// ── MediaPipe Face Mesh Setup ────────────────────────────────────
let faceMesh = null;
let faceMeshReady = false;
let analysisActive = false;

// Accumulated analysis data
const analysisData = {
    eyeContactFrames: 0,
    totalFrames: 0,
    expressions: { neutral: 0, happy: 0, focused: 0 },
    headMovements: [],
    headStabilityScores: [],
    currentEyeContact: false,
    currentExpression: 'neutral',
};

// ── Silence & Speech Tracking ────────────────────────────────────
let silenceTracker = {
    totalDuration: 0,
    silenceDuration: 0,
    isSpeaking: false,
    audioContext: null,
    analyser: null,
    silenceThreshold: 15,  // dB threshold below which is considered silence
    checkInterval: null,
};

/**
 * Initialize audio level monitoring for silence detection.
 */
function initSilenceDetection(stream) {
    try {
        silenceTracker.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const source = silenceTracker.audioContext.createMediaStreamSource(stream);
        silenceTracker.analyser = silenceTracker.audioContext.createAnalyser();
        silenceTracker.analyser.fftSize = 256;
        source.connect(silenceTracker.analyser);

        silenceTracker.totalDuration = 0;
        silenceTracker.silenceDuration = 0;

        // Check audio levels every 200ms
        silenceTracker.checkInterval = setInterval(() => {
            if (!analysisActive) return;

            const dataArray = new Uint8Array(silenceTracker.analyser.frequencyBinCount);
            silenceTracker.analyser.getByteFrequencyData(dataArray);

            // Calculate average volume
            const average = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;

            silenceTracker.totalDuration += 0.2; // 200ms intervals
            if (average < silenceTracker.silenceThreshold) {
                silenceTracker.silenceDuration += 0.2;
                silenceTracker.isSpeaking = false;
            } else {
                silenceTracker.isSpeaking = true;
            }
        }, 200);

        return true;
    } catch (e) {
        console.warn('[Analysis] Silence detection init failed:', e);
        return false;
    }
}

/**
 * Get silence percentage.
 */
function getSilencePercentage() {
    if (silenceTracker.totalDuration === 0) return 0;
    return Math.round((silenceTracker.silenceDuration / silenceTracker.totalDuration) * 100);
}

/**
 * Stop silence detection.
 */
function stopSilenceDetection() {
    if (silenceTracker.checkInterval) {
        clearInterval(silenceTracker.checkInterval);
        silenceTracker.checkInterval = null;
    }
    if (silenceTracker.audioContext && silenceTracker.audioContext.state !== 'closed') {
        silenceTracker.audioContext.close().catch(() => {});
    }
}

/**
 * Initialize MediaPipe Face Mesh tracking on a video element.
 */
async function initFaceTracking(videoElement, canvasElement) {
    if (!window.FaceMesh) {
        console.warn('[Analysis] MediaPipe FaceMesh not loaded. Using simulated tracking.');
        faceMeshReady = false;
        return false;
    }

    try {
        faceMesh = new FaceMesh({
            locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
        });

        faceMesh.setOptions({
            maxNumFaces: 1,
            refineLandmarks: true,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5
        });

        faceMesh.onResults((results) => {
            if (!analysisActive) return;
            processFrameResults(results, canvasElement);
        });

        const camera = new Camera(videoElement, {
            onFrame: async () => {
                if (faceMesh && analysisActive) {
                    await faceMesh.send({ image: videoElement });
                }
            },
            width: 640,
            height: 480
        });
        await camera.start();
        faceMeshReady = true;
        return true;
    } catch (error) {
        console.warn('[Analysis] Face tracking initialization failed:', error);
        faceMeshReady = false;
        return false;
    }
}

/**
 * Process face mesh results for each frame.
 */
function processFrameResults(results, canvasElement) {
    analysisData.totalFrames++;

    if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
        const landmarks = results.multiFaceLandmarks[0];

        const eyeContact = calculateEyeContact(landmarks);
        analysisData.currentEyeContact = eyeContact;
        if (eyeContact) analysisData.eyeContactFrames++;

        const expression = detectExpression(landmarks);
        analysisData.currentExpression = expression;
        analysisData.expressions[expression] = (analysisData.expressions[expression] || 0) + 1;

        const headPose = getHeadPose(landmarks);
        analysisData.headMovements.push(headPose);

        if (canvasElement) {
            drawFaceOverlay(canvasElement, landmarks, eyeContact, expression);
        }
    }
}

/**
 * Calculate eye contact by checking iris position relative to eye center.
 */
function calculateEyeContact(landmarks) {
    try {
        const rightIris = landmarks[468];
        const rightEyeInner = landmarks[133];
        const rightEyeOuter = landmarks[33];
        const leftIris = landmarks[473];
        const leftEyeInner = landmarks[362];
        const leftEyeOuter = landmarks[263];

        const rightRatio = (rightIris.x - rightEyeOuter.x) / (rightEyeInner.x - rightEyeOuter.x);
        const leftRatio = (leftIris.x - leftEyeInner.x) / (leftEyeOuter.x - leftEyeInner.x);

        const avgRatio = (rightRatio + leftRatio) / 2;
        return avgRatio > 0.3 && avgRatio < 0.7;
    } catch {
        return false;
    }
}

/**
 * Simple expression detection based on mouth and eyebrow landmarks.
 */
function detectExpression(landmarks) {
    try {
        const upperLip = landmarks[13];
        const lowerLip = landmarks[14];
        const mouthLeft = landmarks[61];
        const mouthRight = landmarks[291];

        const mouthOpenDist = Math.abs(upperLip.y - lowerLip.y);
        const mouthWidth = Math.abs(mouthRight.x - mouthLeft.x);
        const mouthRatio = mouthOpenDist / mouthWidth;

        const mouthCornerAvgY = (mouthLeft.y + mouthRight.y) / 2;
        const mouthCenterY = (upperLip.y + lowerLip.y) / 2;
        const smileIndicator = mouthCenterY - mouthCornerAvgY;

        if (smileIndicator > 0.01 && mouthRatio > 0.05) return 'happy';
        if (mouthRatio < 0.03) return 'focused';
        return 'neutral';
    } catch {
        return 'neutral';
    }
}

/**
 * Get head pose (tilt) from landmarks.
 */
function getHeadPose(landmarks) {
    try {
        const nose = landmarks[1];
        const leftEar = landmarks[234];
        const rightEar = landmarks[454];
        const tiltX = nose.x - (leftEar.x + rightEar.x) / 2;
        const tiltY = nose.y - (leftEar.y + rightEar.y) / 2;
        return { tiltX, tiltY, timestamp: Date.now() };
    } catch {
        return { tiltX: 0, tiltY: 0, timestamp: Date.now() };
    }
}

/**
 * Draw face tracking overlay on canvas.
 */
function drawFaceOverlay(canvas, landmarks, eyeContact, expression) {
    const ctx = canvas.getContext('2d');
    canvas.width = canvas.parentElement?.clientWidth || 640;
    canvas.height = canvas.parentElement?.clientHeight || 480;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Eye contact indicator
    ctx.fillStyle = eyeContact ? 'rgba(16, 185, 129, 0.7)' : 'rgba(239, 68, 68, 0.7)';
    ctx.beginPath();
    ctx.arc(canvas.width - 25, 25, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'white';
    ctx.font = '12px Inter';
    ctx.textAlign = 'right';
    ctx.fillText(eyeContact ? 'Eye Contact ✓' : 'Look at camera', canvas.width - 40, 30);

    // Speaking indicator
    ctx.fillStyle = silenceTracker.isSpeaking ? 'rgba(16, 185, 129, 0.7)' : 'rgba(245, 158, 11, 0.5)';
    ctx.beginPath();
    ctx.arc(canvas.width - 25, 50, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText(silenceTracker.isSpeaking ? 'Speaking' : 'Silence', canvas.width - 40, 55);
}

/**
 * Start analysis tracking.
 */
function startAnalysis() {
    analysisActive = true;
    analysisData.eyeContactFrames = 0;
    analysisData.totalFrames = 0;
    analysisData.expressions = { neutral: 0, happy: 0, focused: 0 };
    analysisData.headMovements = [];
}

/**
 * Stop analysis and compute final metrics.
 */
function stopAnalysis() {
    analysisActive = false;
    stopSilenceDetection();
    return getAnalysisResults();
}

/**
 * Get computed analysis results.
 */
function getAnalysisResults() {
    const total = analysisData.totalFrames || 1;
    const eyeContactPct = (analysisData.eyeContactFrames / total) * 100;

    let headStability = 70;
    if (analysisData.headMovements.length > 10) {
        const tiltXValues = analysisData.headMovements.map(h => h.tiltX);
        const variance = calculateVariance(tiltXValues);
        headStability = Math.max(20, Math.min(100, 100 - variance * 5000));
    }

    return {
        eye_contact_pct: Math.round(eyeContactPct),
        head_stability: Math.round(headStability),
        expressions: analysisData.expressions,
        total_frames: total,
        silence_percentage: getSilencePercentage(),
    };
}

function calculateVariance(arr) {
    if (arr.length === 0) return 0;
    const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
    return arr.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / arr.length;
}

// ── Speech Analysis Functions (STRICT) ───────────────────────────

const FILLER_WORDS = ['um', 'uh', 'like', 'you know', 'basically', 'actually', 'literally',
    'sort of', 'kind of', 'right', 'okay so', 'well', 'so yeah',
    'i mean', 'er', 'ah', 'hmm', 'uhhh', 'umm'];

/**
 * Count filler words in a transcript — STRICT counting.
 */
function countFillerWords(transcript) {
    if (!transcript) return { count: 0, details: {} };
    const lower = transcript.toLowerCase();
    const details = {};
    let totalCount = 0;

    FILLER_WORDS.forEach(filler => {
        const regex = new RegExp(`\\b${filler}\\b`, 'gi');
        const matches = lower.match(regex);
        if (matches) {
            details[filler] = matches.length;
            totalCount += matches.length;
        }
    });

    return { count: totalCount, details };
}

/**
 * Calculate speaking speed (words per minute).
 */
function calculateSpeakingSpeed(transcript, durationSeconds) {
    if (!transcript || !durationSeconds) return 0;
    const wordCount = transcript.trim().split(/\s+/).filter(w => w.length > 0).length;
    return Math.round((wordCount / durationSeconds) * 60);
}

/**
 * Count total words in transcript.
 */
function countWords(transcript) {
    if (!transcript) return 0;
    return transcript.trim().split(/\s+/).filter(w => w.length > 0).length;
}

/**
 * STRICT: Detect if a specific answer is a "no answer" (silence/empty).
 * Returns true if the answer has no meaningful content.
 */
function isNoAnswer(answerText) {
    if (!answerText) return true;
    const cleaned = answerText.replace(/[^a-zA-Z]/g, '').trim();
    if (cleaned.length < 3) return true;
    // Check if it's only filler words
    const words = answerText.toLowerCase().trim().split(/\s+/);
    const meaningfulWords = words.filter(w => !FILLER_WORDS.includes(w) && w.length > 1);
    return meaningfulWords.length < 2;
}

/**
 * Count how many questions got no meaningful answer.
 */
function countNoAnswerQuestions(transcripts) {
    let count = 0;
    transcripts.forEach(t => {
        if (isNoAnswer(t.answer) || t.answer === '(No speech detected)' || t.answer === '(No audio recorded)') {
            count++;
        }
    });
    return count;
}

// ── Simulated tracking (fallback when MediaPipe is not available) ──
let simulatedInterval = null;

function startSimulatedTracking() {
    analysisActive = true;
    analysisData.eyeContactFrames = 0;
    analysisData.totalFrames = 0;
    analysisData.expressions = { neutral: 0, happy: 0, focused: 0 };
    analysisData.headMovements = [];

    simulatedInterval = setInterval(() => {
        if (!analysisActive) return;
        analysisData.totalFrames++;

        const eyeProb = 0.6 + Math.random() * 0.2;
        if (Math.random() < eyeProb) {
            analysisData.eyeContactFrames++;
            analysisData.currentEyeContact = true;
        } else {
            analysisData.currentEyeContact = false;
        }

        const rand = Math.random();
        if (rand < 0.5) analysisData.expressions.neutral++;
        else if (rand < 0.8) analysisData.expressions.focused++;
        else analysisData.expressions.happy++;

        analysisData.headMovements.push({
            tiltX: (Math.random() - 0.5) * 0.05,
            tiltY: (Math.random() - 0.5) * 0.03,
            timestamp: Date.now()
        });
    }, 200);
}

function stopSimulatedTracking() {
    analysisActive = false;
    if (simulatedInterval) {
        clearInterval(simulatedInterval);
        simulatedInterval = null;
    }
    stopSilenceDetection();
    return getAnalysisResults();
}

/**
 * Get real-time metrics for sidebar display.
 */
function getCurrentMetrics() {
    const total = analysisData.totalFrames || 1;
    return {
        eyeContact: Math.round((analysisData.eyeContactFrames / total) * 100),
        isEyeContact: analysisData.currentEyeContact,
        expression: analysisData.currentExpression,
        totalFrames: total,
        isSpeaking: silenceTracker.isSpeaking,
        silencePercent: getSilencePercentage(),
    };
}
