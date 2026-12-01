/**
 * interview.js - Interview session flow with Language Selection step.
 * Flow: Permissions → Job Details → Language Selection → Live Interview
 * Includes strict answer validation and silence tracking.
 */

let mediaStream = null;
let mediaRecorder = null;
let audioChunks = [];
let currentQuestionIndex = 0;
let questions = [];
let sessionStartTime = null;
let questionStartTime = null;
let allTranscripts = [];
let isRecording = false;
let metricsInterval = null;
let selectedLanguageVariant = 'american';

// ── Language variant → BCP-47 voice tag mapping ──────────────────
const LANGUAGE_VOICE_MAP = {
    'american': 'en-US',
    'british': 'en-GB',
    'indian': 'en-IN',
    'australian': 'en-AU',
    'canadian': 'en-CA',
};

document.addEventListener('DOMContentLoaded', () => {
    if (!checkAuth()) return;
    setupNavbar();
    initializeSteps();
    populateLanguageCards();
});

// ── Step Management (4 steps now) ────────────────────────────────
function initializeSteps() {
    showStep(1);
}

function showStep(stepNum) {
    document.querySelectorAll('.step-content').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.step-dot').forEach((dot, i) => {
        dot.classList.remove('active', 'completed');
        if (i + 1 < stepNum) dot.classList.add('completed');
        if (i + 1 === stepNum) dot.classList.add('active');
    });
    const step = document.getElementById(`step-${stepNum}`);
    if (step) step.classList.add('active');
}

// ── Language Selection ───────────────────────────────────────────
function populateLanguageCards() {
    const container = document.getElementById('language-cards');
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
             data-variant="${v.id}" onclick="selectLanguage('${v.id}')">
            <div class="language-flag">${v.flag}</div>
            <div class="language-name">${v.name}</div>
            <div class="language-desc">${v.desc}</div>
        </div>
    `).join('');
}

function selectLanguage(variant) {
    selectedLanguageVariant = variant;
    document.querySelectorAll('.language-card').forEach(card => {
        card.classList.toggle('selected', card.dataset.variant === variant);
    });
    document.getElementById('lang-next-btn').disabled = false;
}

// ── Step 1: Permissions ──────────────────────────────────────────
async function requestPermissions() {
    const camStatus = document.getElementById('camera-status');
    const micStatus = document.getElementById('mic-status');
    const nextBtn = document.getElementById('perm-next-btn');

    try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error("Browser blocks camera access (make sure you are using http://localhost:5000 and not your IP address).");
        }

        mediaStream = await navigator.mediaDevices.getUserMedia({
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

function goToStep2() { showStep(2); }
function goToStep3() {
    // Validate job details first
    const role = document.getElementById('job-role').value.trim();
    const experience = document.getElementById('experience-level').value;
    if (!role) { showToast('Please enter the job role.', 'error'); return; }
    if (!experience) { showToast('Please select your experience level.', 'error'); return; }
    showStep(3);
}

// ── Step 3: Language Selected → Generate Questions & Start ───────
async function startInterview() {
    const role = document.getElementById('job-role').value.trim();
    const description = document.getElementById('job-description').value.trim();
    const experience = document.getElementById('experience-level').value;

    showLoading('Generating interview questions with AI...');

    const data = await apiCall('/interview/generate-questions', 'POST', {
        job_role: role,
        job_description: description,
        experience_level: experience,
        language_variant: selectedLanguageVariant
    });

    hideLoading();

    if (data.error) {
        showToast(data.error, 'error');
        return;
    }

    questions = data.questions || [];
    if (questions.length === 0) {
        showToast('Failed to generate questions. Please try again.', 'error');
        return;
    }

    window._interviewSession = { role, description, experience, language: selectedLanguageVariant };

    showStep(4);
    startSession();
}

// ── Step 4: Live Interview Session ───────────────────────────────
function startSession() {
    sessionStartTime = Date.now();
    currentQuestionIndex = 0;
    allTranscripts = [];

    // Setup video
    const video = document.getElementById('session-video');
    if (video && mediaStream) {
        video.srcObject = mediaStream;
        video.play();
    }

    // Start silence detection
    if (mediaStream) {
        initSilenceDetection(mediaStream);
    }

    // Start face tracking (simulated if MediaPipe not available)
    const canvas = document.getElementById('face-canvas');
    if (window.FaceMesh && window.Camera) {
        initFaceTracking(video, canvas).then(success => {
            if (success) startAnalysis();
            else startSimulatedTracking();
        });
    } else {
        startSimulatedTracking();
    }

    // Start metrics refresh
    metricsInterval = setInterval(updateMetricsSidebar, 500);

    // Show first question
    presentQuestion(0);
}

function presentQuestion(index) {
    if (index >= questions.length) {
        finishInterview();
        return;
    }

    currentQuestionIndex = index;
    questionStartTime = Date.now();

    const questionNumEl = document.getElementById('question-number');
    const questionTextEl = document.getElementById('question-text');

    questionNumEl.textContent = `Question ${index + 1} of ${questions.length}`;
    questionTextEl.textContent = questions[index];

    // Speak question using Web Speech API with selected accent
    speakQuestion(questions[index]);

    // Start recording for this question
    startRecording();

    // Update next button
    const nextBtn = document.getElementById('next-question-btn');
    nextBtn.textContent = index < questions.length - 1 ? 'Next Question →' : 'Finish Interview';
}

function speakQuestion(text) {
    if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 0.9;
        utterance.pitch = 1;
        utterance.volume = 0.8;

        // Select voice matching the chosen language variant
        const targetLang = LANGUAGE_VOICE_MAP[selectedLanguageVariant] || 'en-US';
        const voices = window.speechSynthesis.getVoices();

        // Try to find a voice matching the exact locale
        let voice = voices.find(v => v.lang === targetLang);
        // Fallback: any voice starting with the lang prefix
        if (!voice) voice = voices.find(v => v.lang.startsWith(targetLang.split('-')[0]));
        // Fallback: any English voice
        if (!voice) voice = voices.find(v => v.lang.startsWith('en'));

        if (voice) utterance.voice = voice;
        utterance.lang = targetLang;

        window.speechSynthesis.speak(utterance);
    }
}

function startRecording() {
    if (!mediaStream) return;

    audioChunks = [];
    isRecording = true;

    try {
        mediaRecorder = new MediaRecorder(mediaStream, {
            mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
                ? 'audio/webm;codecs=opus' : 'audio/webm'
        });

        mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) audioChunks.push(e.data);
        };

        mediaRecorder.start(1000);
    } catch (e) {
        console.error('[Recording] Error:', e);
    }

    const indicator = document.getElementById('recording-indicator');
    if (indicator) indicator.classList.remove('hidden');
}

function stopRecording() {
    return new Promise((resolve) => {
        if (!mediaRecorder || mediaRecorder.state === 'inactive') {
            resolve(new Blob([], { type: 'audio/webm' }));
            return;
        }

        isRecording = false;
        mediaRecorder.onstop = () => {
            const blob = new Blob(audioChunks, { type: 'audio/webm' });
            resolve(blob);
        };
        mediaRecorder.stop();

        const indicator = document.getElementById('recording-indicator');
        if (indicator) indicator.classList.add('hidden');
    });
}

async function nextQuestion() {
    const audioBlob = await stopRecording();
    const duration = (Date.now() - questionStartTime) / 1000;

    // Transcribe audio
    if (audioBlob.size > 0) {
        const formData = new FormData();
        formData.append('audio', audioBlob, 'answer.webm');
        const result = await apiCall('/interview/transcribe', 'POST', formData, true);
        const answerText = result.transcript || '';
        allTranscripts.push({
            question: questions[currentQuestionIndex],
            answer: answerText || '(No speech detected)',
            duration: duration,
            isNoAnswer: isNoAnswer(answerText)
        });
    } else {
        allTranscripts.push({
            question: questions[currentQuestionIndex],
            answer: '(No audio recorded)',
            duration: duration,
            isNoAnswer: true
        });
    }

    presentQuestion(currentQuestionIndex + 1);
}

async function finishInterview() {
    // Stop recording last answer
    const audioBlob = await stopRecording();
    const duration = (Date.now() - (questionStartTime || Date.now())) / 1000;

    if (audioBlob.size > 0) {
        const formData = new FormData();
        formData.append('audio', audioBlob, 'answer.webm');
        const result = await apiCall('/interview/transcribe', 'POST', formData, true);
        const answerText = result.transcript || '';
        allTranscripts.push({
            question: questions[currentQuestionIndex],
            answer: answerText || '(No speech detected)',
            duration: duration,
            isNoAnswer: isNoAnswer(answerText)
        });
    }

    if (metricsInterval) clearInterval(metricsInterval);
    window.speechSynthesis?.cancel();

    // Get analysis results
    let faceResults;
    if (faceMeshReady) {
        faceResults = stopAnalysis();
    } else {
        faceResults = stopSimulatedTracking();
    }

    // Build full transcript
    const fullTranscript = allTranscripts
        .map(t => `Q: ${t.question}\nA: ${t.answer}`)
        .join('\n\n');
        
    const answersOnly = allTranscripts.map(t => t.answer).join(' ');

    const totalDuration = Math.round((Date.now() - sessionStartTime) / 1000);

    // STRICT: Count speech metrics including no-answer detection
    const fillerData = countFillerWords(answersOnly);
    const totalWords = countWords(answersOnly);
    const speed = calculateSpeakingSpeed(answersOnly, totalDuration);
    const noAnswerCount = countNoAnswerQuestions(allTranscripts);

    showLoading('AI is analyzing your interview performance...');

    const session = window._interviewSession || {};
    const result = await apiCall('/interview/analyze', 'POST', {
        transcript: fullTranscript,
        transcript_data: allTranscripts,
        analysis_data: {
            ...faceResults,
            filler_count: fillerData.count,
            speaking_speed_wpm: speed,
            total_words: totalWords,
            duration_seconds: totalDuration,
            no_answer_questions: noAnswerCount,
            total_questions: questions.length,
            silence_percentage: faceResults.silence_percentage || getSilencePercentage(),
        },
        job_role: session.role || '',
        job_description: session.description || '',
        experience_level: session.experience || '',
        duration_seconds: totalDuration,
        language_variant: selectedLanguageVariant,
    });

    hideLoading();

    // Stop media
    if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
    }

    // Store results and redirect to scorecard
    localStorage.setItem('lastScorecard', JSON.stringify(result));
    window.location.href = '/scorecard.html';
}

// ── Real-time Metrics Sidebar ────────────────────────────────────
function updateMetricsSidebar() {
    const metrics = getCurrentMetrics();

    const eyeEl = document.getElementById('metric-eye-contact');
    const exprEl = document.getElementById('metric-expression');
    const eyeBar = document.getElementById('metric-eye-bar');
    const speechEl = document.getElementById('metric-speech-status');
    const silenceEl = document.getElementById('metric-silence');

    if (eyeEl) eyeEl.textContent = metrics.eyeContact + '%';
    if (exprEl) exprEl.textContent = capitalizeFirst(metrics.expression);
    if (eyeBar) eyeBar.style.width = metrics.eyeContact + '%';
    if (speechEl) {
        speechEl.textContent = metrics.isSpeaking ? '🟢 Speaking' : '🔴 Silent';
        speechEl.style.color = metrics.isSpeaking ? 'var(--success)' : 'var(--danger)';
    }
    if (silenceEl) silenceEl.textContent = metrics.silencePercent + '%';

    // Color coding for eye contact
    const eyeCard = document.getElementById('eye-contact-card');
    if (eyeCard) {
        eyeCard.className = 'metric-card';
        if (metrics.eyeContact >= 60) eyeCard.classList.add('metric-good');
        else if (metrics.eyeContact >= 40) eyeCard.classList.add('metric-warning');
        else eyeCard.classList.add('metric-bad');
    }
}

function capitalizeFirst(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
}

function skipToFinish() {
    finishInterview();
}
