/**
 * communication.js - Communication analyzer session flow with Language Selection.
 * Flow: Permissions → Language Selection + Start → Live Session
 * Includes strict answer validation and silence tracking.
 */

let commMediaStream = null;
let commMediaRecorder = null;
let commAudioChunks = [];
let commQuestionIndex = 0;
let commQuestions = [];
let commSessionStart = null;
let commQuestionStart = null;
let commTranscripts = [];
let commIsRecording = false;
let commMetricsInterval = null;
let commSelectedLanguage = 'american';

// ── Language voice mapping ───────────────────────────────────────
const COMM_VOICE_MAP = {
    'american': 'en-US',
    'british': 'en-GB',
    'indian': 'en-IN',
    'australian': 'en-AU',
    'canadian': 'en-CA',
};

document.addEventListener('DOMContentLoaded', () => {
    if (!checkAuth()) return;
    setupNavbar();
    showCommStep(1);
    populateCommLanguageCards();
});

// ── Step Management ──────────────────────────────────────────────
function showCommStep(stepNum) {
    document.querySelectorAll('.step-content').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.step-dot').forEach((dot, i) => {
        dot.classList.remove('active', 'completed');
        if (i + 1 < stepNum) dot.classList.add('completed');
        if (i + 1 === stepNum) dot.classList.add('active');
    });
    const step = document.getElementById(`comm-step-${stepNum}`);
    if (step) step.classList.add('active');
}

// ── Language Selection ───────────────────────────────────────────
function populateCommLanguageCards() {
    const container = document.getElementById('comm-language-cards');
    if (!container) return;

    const variants = [
        { id: 'american', flag: '🇺🇸', name: 'American English', desc: 'US pronunciation & idioms' },
        { id: 'british', flag: '🇬🇧', name: 'British English', desc: 'UK pronunciation & idioms' },
        { id: 'indian', flag: '🇮🇳', name: 'Indian English', desc: 'Indian English style' },
        { id: 'australian', flag: '🇦🇺', name: 'Australian English', desc: 'Australian pronunciation' },
        { id: 'canadian', flag: '🇨🇦', name: 'Canadian English', desc: 'Canadian English style' },
    ];

    container.innerHTML = variants.map(v => `
        <div class="language-card ${v.id === 'american' ? 'selected' : ''}" 
             data-variant="${v.id}" onclick="selectCommLanguage('${v.id}')">
            <div class="language-flag">${v.flag}</div>
            <div class="language-name">${v.name}</div>
            <div class="language-desc">${v.desc}</div>
        </div>
    `).join('');
}

function selectCommLanguage(variant) {
    commSelectedLanguage = variant;
    document.querySelectorAll('#comm-language-cards .language-card').forEach(card => {
        card.classList.toggle('selected', card.dataset.variant === variant);
    });
}

// ── Step 1: Permissions ──────────────────────────────────────────
async function requestCommPermissions() {
    const camStatus = document.getElementById('comm-camera-status');
    const micStatus = document.getElementById('comm-mic-status');
    const nextBtn = document.getElementById('comm-perm-next-btn');

    try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error("Browser blocks camera access (make sure you are using http://localhost:5000 and not your IP address).");
        }

        commMediaStream = await navigator.mediaDevices.getUserMedia({
            video: { width: 640, height: 480, facingMode: 'user' },
            audio: { echoCancellation: true, noiseSuppression: true }
        });

        camStatus.textContent = '✓ Granted';
        camStatus.className = 'status granted';
        micStatus.textContent = '✓ Granted';
        micStatus.className = 'status granted';
        nextBtn.disabled = false;
        showToast('Camera & microphone access granted!', 'success');
    } catch (error) {
        console.error('[Permissions]', error);
        camStatus.textContent = '✕ Denied';
        camStatus.className = 'status denied';
        micStatus.textContent = '✕ Denied';
        micStatus.className = 'status denied';
        if (error.name === 'NotAllowedError') {
            showToast('Please allow camera and microphone access in your browser settings to continue.', 'error');
        } else {
            showToast('Error accessing camera/microphone: ' + error.message, 'error');
        }
    }
}

function goToCommStep2() {
    showCommStep(2);
}

// ── Step 2: Language Selected → Start Session ────────────────────
async function startCommSession() {
    showLoading('Generating communication questions...');

    const data = await apiCall('/communication/generate-questions', 'POST', {
        language_variant: commSelectedLanguage
    });
    hideLoading();

    if (data.error) {
        showToast(data.error, 'error');
        return;
    }

    commQuestions = data.questions || [];
    if (commQuestions.length === 0) {
        showToast('Failed to generate questions. Please try again.', 'error');
        return;
    }

    showCommStep(3);
    commSessionStart = Date.now();
    commQuestionIndex = 0;
    commTranscripts = [];

    // Setup video
    const video = document.getElementById('comm-session-video');
    if (video && commMediaStream) {
        video.srcObject = commMediaStream;
        video.play();
    }

    // Start silence detection
    if (commMediaStream) {
        initSilenceDetection(commMediaStream);
    }

    // Start tracking
    if (window.FaceMesh && window.Camera) {
        const canvas = document.getElementById('comm-face-canvas');
        initFaceTracking(video, canvas).then(success => {
            if (success) startAnalysis();
            else startSimulatedTracking();
        });
    } else {
        startSimulatedTracking();
    }

    commMetricsInterval = setInterval(updateCommMetrics, 500);
    presentCommQuestion(0);
}

function presentCommQuestion(index) {
    if (index >= commQuestions.length) {
        finishCommSession();
        return;
    }

    commQuestionIndex = index;
    commQuestionStart = Date.now();

    document.getElementById('comm-question-number').textContent = `Question ${index + 1} of ${commQuestions.length}`;
    document.getElementById('comm-question-text').textContent = commQuestions[index];

    // Speak the question with selected accent
    if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(commQuestions[index]);
        utterance.rate = 0.9;
        utterance.pitch = 1;

        const targetLang = COMM_VOICE_MAP[commSelectedLanguage] || 'en-US';
        const voices = window.speechSynthesis.getVoices();
        let voice = voices.find(v => v.lang === targetLang);
        if (!voice) voice = voices.find(v => v.lang.startsWith(targetLang.split('-')[0]));
        if (!voice) voice = voices.find(v => v.lang.startsWith('en'));
        if (voice) utterance.voice = voice;
        utterance.lang = targetLang;

        window.speechSynthesis.speak(utterance);
    }

    commStartRecording();

    const nextBtn = document.getElementById('comm-next-btn');
    nextBtn.textContent = index < commQuestions.length - 1 ? 'Next Question →' : 'Finish Session';
}

function commStartRecording() {
    if (!commMediaStream) return;
    commAudioChunks = [];
    commIsRecording = true;

    try {
        commMediaRecorder = new MediaRecorder(commMediaStream, {
            mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
                ? 'audio/webm;codecs=opus' : 'audio/webm'
        });
        commMediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) commAudioChunks.push(e.data);
        };
        commMediaRecorder.start(1000);
    } catch (e) {
        console.error('[Comm Recording]', e);
    }

    const indicator = document.getElementById('comm-recording-indicator');
    if (indicator) indicator.classList.remove('hidden');
}

function commStopRecording() {
    return new Promise((resolve) => {
        if (!commMediaRecorder || commMediaRecorder.state === 'inactive') {
            resolve(new Blob([], { type: 'audio/webm' }));
            return;
        }
        commIsRecording = false;
        commMediaRecorder.onstop = () => {
            resolve(new Blob(commAudioChunks, { type: 'audio/webm' }));
        };
        commMediaRecorder.stop();

        const indicator = document.getElementById('comm-recording-indicator');
        if (indicator) indicator.classList.add('hidden');
    });
}

async function nextCommQuestion() {
    const audioBlob = await commStopRecording();
    const duration = (Date.now() - commQuestionStart) / 1000;

    if (audioBlob.size > 0) {
        const formData = new FormData();
        formData.append('audio', audioBlob, 'answer.webm');
        const result = await apiCall('/communication/transcribe', 'POST', formData, true);
        const answerText = result.transcript || '';
        commTranscripts.push({
            question: commQuestions[commQuestionIndex],
            answer: answerText || '(No speech detected)',
            duration: duration,
            isNoAnswer: isNoAnswer(answerText)
        });
    } else {
        commTranscripts.push({
            question: commQuestions[commQuestionIndex],
            answer: '(No audio recorded)',
            duration: duration,
            isNoAnswer: true
        });
    }

    presentCommQuestion(commQuestionIndex + 1);
}

async function finishCommSession() {
    const audioBlob = await commStopRecording();
    const duration = (Date.now() - (commQuestionStart || Date.now())) / 1000;

    if (audioBlob.size > 0) {
        const formData = new FormData();
        formData.append('audio', audioBlob, 'answer.webm');
        const result = await apiCall('/communication/transcribe', 'POST', formData, true);
        const answerText = result.transcript || '';
        commTranscripts.push({
            question: commQuestions[commQuestionIndex],
            answer: answerText || '(No speech detected)',
            duration: duration,
            isNoAnswer: isNoAnswer(answerText)
        });
    }

    if (commMetricsInterval) clearInterval(commMetricsInterval);
    window.speechSynthesis?.cancel();

    let faceResults;
    if (faceMeshReady) faceResults = stopAnalysis();
    else faceResults = stopSimulatedTracking();

    const fullTranscript = commTranscripts
        .map(t => `Q: ${t.question}\nA: ${t.answer}`)
        .join('\n\n');
    const answersOnly = commTranscripts.map(t => t.answer).join(' ');

    const totalDuration = Math.round((Date.now() - commSessionStart) / 1000);
    const fillerData = countFillerWords(answersOnly);
    const totalWords = countWords(answersOnly);
    const speed = calculateSpeakingSpeed(answersOnly, totalDuration);
    const noAnswerCount = countNoAnswerQuestions(commTranscripts);

    showLoading('AI is analyzing your communication skills...');

    const result = await apiCall('/communication/analyze', 'POST', {
        transcript: fullTranscript,
        transcript_data: commTranscripts,
        analysis_data: {
            ...faceResults,
            filler_count: fillerData.count,
            speaking_speed_wpm: speed,
            total_words: totalWords,
            duration_seconds: totalDuration,
            no_answer_questions: noAnswerCount,
            total_questions: commQuestions.length,
            silence_percentage: faceResults.silence_percentage || getSilencePercentage(),
        },
        duration_seconds: totalDuration,
        language_variant: commSelectedLanguage,
    });

    hideLoading();

    if (commMediaStream) {
        commMediaStream.getTracks().forEach(track => track.stop());
    }

    localStorage.setItem('lastScorecard', JSON.stringify(result));
    window.location.href = '/scorecard.html';
}

function updateCommMetrics() {
    const metrics = getCurrentMetrics();
    const eyeEl = document.getElementById('comm-metric-eye');
    const exprEl = document.getElementById('comm-metric-expr');
    const eyeBar = document.getElementById('comm-eye-bar');
    const speechEl = document.getElementById('comm-metric-speech');
    const silenceEl = document.getElementById('comm-metric-silence');

    if (eyeEl) eyeEl.textContent = metrics.eyeContact + '%';
    if (exprEl) exprEl.textContent = metrics.expression.charAt(0).toUpperCase() + metrics.expression.slice(1);
    if (eyeBar) eyeBar.style.width = metrics.eyeContact + '%';
    if (speechEl) {
        speechEl.textContent = metrics.isSpeaking ? '🟢 Speaking' : '🔴 Silent';
        speechEl.style.color = metrics.isSpeaking ? 'var(--success)' : 'var(--danger)';
    }
    if (silenceEl) silenceEl.textContent = metrics.silencePercent + '%';
}

function skipCommSession() {
    finishCommSession();
}
