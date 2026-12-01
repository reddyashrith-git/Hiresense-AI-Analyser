/**
 * scorecard.js - Score display with animated charts and PDF download.
 */

document.addEventListener('DOMContentLoaded', () => {
    if (!checkAuth()) return;
    setupNavbar();
    loadScorecard();
});

function loadScorecard() {
    const data = localStorage.getItem('lastScorecard');
    if (!data) {
        showToast('No scorecard data found.', 'error');
        return;
    }

    const scores = JSON.parse(data);
    displayScores(scores);
}

function displayScores(scores) {
    // ── Overall Score Ring ────────────────────────────────────────
    const overallScore = scores.overall_score || 0;
    animateScoreNumber('overall-score-number', overallScore);
    drawScoreRing('score-ring-canvas', overallScore);

    // ── Section Scores ───────────────────────────────────────────
    const sections = [
        { id: 'confidence', label: 'Confidence', score: scores.confidence_score || 0 },
        { id: 'communication', label: 'Communication', score: scores.communication_score || 0 },
        { id: 'body-language', label: 'Body Language', score: scores.body_language_score || 0 },
        { id: 'eye-contact', label: 'Eye Contact', score: scores.eye_contact_score || 0 },
    ];

    sections.forEach(section => {
        const valueEl = document.getElementById(`score-${section.id}`);
        const barEl = document.getElementById(`bar-${section.id}`);
        if (valueEl) animateScoreNumber(valueEl.id, section.score);
        if (barEl) {
            setTimeout(() => {
                barEl.style.width = section.score + '%';
            }, 300);
        }
    });

    // ── Feedback Sections ────────────────────────────────────────
    const strengthsList = document.getElementById('strengths-list');
    const weaknessesList = document.getElementById('weaknesses-list');
    const tipsList = document.getElementById('tips-list');

    if (strengthsList) {
        const strengths = parseJsonArray(scores.strengths);
        strengthsList.innerHTML = strengths.map(s => `<li>${s}</li>`).join('');
    }

    if (weaknessesList) {
        const weaknesses = parseJsonArray(scores.weaknesses);
        weaknessesList.innerHTML = weaknesses.map(w => `<li>${w}</li>`).join('');
    }

    if (tipsList) {
        const tips = parseJsonArray(scores.tips);
        tipsList.innerHTML = tips.map(t => `<li>${t}</li>`).join('');
    }

    // ── Detailed Question Evaluations ──────────────────────────────
    const detailedList = document.getElementById('detailed-feedback-list');
    const evaluations = scores.question_evaluations;

    if (detailedList) {
        if (evaluations && Array.isArray(evaluations) && evaluations.length > 0) {
            detailedList.innerHTML = evaluations.map((q, index) => `
                <div class="detailed-feedback-item animate-in" style="animation-delay: ${0.5 + index * 0.1}s;">
                    <div class="feedback-q-header">
                        <div class="feedback-q-text">Q${index + 1}: ${q.question || 'Question'}</div>
                        <div class="feedback-q-score" title="Score based on relevance and brevity">Score: ${q.score !== undefined ? q.score : 0}/100</div>
                    </div>
                    
                    <div class="feedback-a-text">
                        " ${q.transcribed_text || '(No audible answer recorded)'} "
                    </div>
                    
                    <div class="feedback-analysis">
                        <div class="feedback-analysis-box">
                            <h4><span style="color:var(--primary-light)">ℹ️</span> Specific Feedback</h4>
                            <p>${q.feedback || 'No specific feedback provided.'}</p>
                            <div style="margin-top:0.5rem; font-size:0.8rem; font-weight:600;">
                                Confidence level: <span style="color:var(--text-primary)">${q.confidence_level || 'Unknown'}</span>
                            </div>
                        </div>
                        <div class="feedback-analysis-box">
                            <h4><span style="color:var(--accent-light)">💡</span> How to Improve</h4>
                            <p>${q.improvement_suggestion || 'Provide more detailed answers to improve.'}</p>
                        </div>
                    </div>
                </div>
            `).join('');
        } else {
            detailedList.innerHTML = `<div class="text-secondary text-center py-4">No detailed question feedback available for this session.</div>`;
        }
    }
}

function parseJsonArray(value) {
    if (Array.isArray(value)) return value;
    if (typeof value === 'string') {
        try {
            const parsed = JSON.parse(value);
            return Array.isArray(parsed) ? parsed : [value];
        } catch {
            return value ? [value] : [];
        }
    }
    return [];
}

// ── Animated Score Counter ───────────────────────────────────────
function animateScoreNumber(elementId, targetValue, duration = 1500) {
    const el = document.getElementById(elementId);
    if (!el) return;

    const startTime = performance.now();
    const startValue = 0;

    function update(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);

        // Ease out cubic
        const eased = 1 - Math.pow(1 - progress, 3);
        const currentValue = Math.round(startValue + (targetValue - startValue) * eased);

        el.textContent = currentValue;
        el.style.color = getScoreColor(currentValue);

        if (progress < 1) {
            requestAnimationFrame(update);
        }
    }

    requestAnimationFrame(update);
}

// ── Score Ring Canvas Drawing ────────────────────────────────────
function drawScoreRing(canvasId, score) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const size = 180;
    canvas.width = size * 2; // Retina
    canvas.height = size * 2;
    canvas.style.width = size + 'px';
    canvas.style.height = size + 'px';
    ctx.scale(2, 2);

    const centerX = size / 2;
    const centerY = size / 2;
    const radius = 70;
    const lineWidth = 10;

    // Animate the ring
    let currentAngle = 0;
    const targetAngle = (score / 100) * 2 * Math.PI;
    const startAngle = -Math.PI / 2;

    function draw() {
        ctx.clearRect(0, 0, size, size);

        // Background ring
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.lineWidth = lineWidth;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Score ring
        if (currentAngle > 0) {
            const gradient = ctx.createLinearGradient(0, 0, size, size);
            if (score >= 80) {
                gradient.addColorStop(0, '#10b981');
                gradient.addColorStop(1, '#34d399');
            } else if (score >= 60) {
                gradient.addColorStop(0, '#f59e0b');
                gradient.addColorStop(1, '#fbbf24');
            } else {
                gradient.addColorStop(0, '#ef4444');
                gradient.addColorStop(1, '#f87171');
            }

            ctx.beginPath();
            ctx.arc(centerX, centerY, radius, startAngle, startAngle + currentAngle);
            ctx.strokeStyle = gradient;
            ctx.lineWidth = lineWidth;
            ctx.lineCap = 'round';
            ctx.stroke();
        }

        if (currentAngle < targetAngle) {
            currentAngle += targetAngle / 60; // ~60 frames
            requestAnimationFrame(draw);
        }
    }

    draw();
}

// ── PDF Download ─────────────────────────────────────────────────
function downloadReport() {
    showToast('Preparing PDF report...', 'info');

    // Use browser print with styled content
    const printWindow = window.open('', '_blank');
    const data = JSON.parse(localStorage.getItem('lastScorecard') || '{}');

    const strengths = parseJsonArray(data.strengths);
    const weaknesses = parseJsonArray(data.weaknesses);
    const tips = parseJsonArray(data.tips);

    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Interview Performance Report</title>
            <style>
                body { font-family: 'Segoe UI', Arial, sans-serif; padding: 40px; color: #1a1a2e; }
                h1 { color: #7c3aed; border-bottom: 2px solid #7c3aed; padding-bottom: 10px; }
                h2 { color: #374151; margin-top: 30px; }
                .score-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; margin: 20px 0; }
                .score-box { padding: 16px; background: #f3f4f6; border-radius: 8px; text-align: center; }
                .score-box .value { font-size: 2em; font-weight: bold; color: #7c3aed; }
                .score-box .label { color: #6b7280; font-size: 0.9em; }
                .overall { text-align: center; padding: 30px; background: linear-gradient(135deg, #7c3aed11, #06b6d411); border-radius: 12px; }
                .overall .value { font-size: 3em; font-weight: bold; color: #7c3aed; }
                ul { padding-left: 20px; }
                li { margin: 8px 0; line-height: 1.6; }
                .section { margin: 20px 0; padding: 16px; border-left: 4px solid; border-radius: 4px; }
                .strengths { border-color: #10b981; background: #10b98111; }
                .weaknesses { border-color: #f59e0b; background: #f59e0b11; }
                .tips { border-color: #06b6d4; background: #06b6d411; }
                .footer { margin-top: 40px; text-align: center; color: #9ca3af; font-size: 0.8em; }
            </style>
        </head>
        <body>
            <h1>🎯 Smart Interview & Communication Analyzer</h1>
            <p>Performance Report — ${new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>

            <div class="overall">
                <div class="value">${data.overall_score || 0}/100</div>
                <div style="color:#6b7280">Overall Score</div>
            </div>

            <div class="score-grid">
                <div class="score-box"><div class="value">${data.confidence_score || 0}</div><div class="label">Confidence</div></div>
                <div class="score-box"><div class="value">${data.communication_score || 0}</div><div class="label">Communication</div></div>
                <div class="score-box"><div class="value">${data.body_language_score || 0}</div><div class="label">Body Language</div></div>
                <div class="score-box"><div class="value">${data.eye_contact_score || 0}</div><div class="label">Eye Contact</div></div>
            </div>

            <div class="section strengths">
                <h2>💪 Strengths</h2>
                <ul>${strengths.map(s => `<li>${s}</li>`).join('')}</ul>
            </div>

            <div class="section weaknesses">
                <h2>⚡ Areas for Improvement</h2>
                <ul>${weaknesses.map(w => `<li>${w}</li>`).join('')}</ul>
            </div>

            <div class="section tips">
                <h2>💡 Improvement Tips</h2>
                <ul>${tips.map(t => `<li>${t}</li>`).join('')}</ul>
            </div>

            <div class="footer">
                Generated by Smart Powered Interview & Communication Analyzer
            </div>
        </body>
        </html>
    `);
    printWindow.document.close();
    setTimeout(() => printWindow.print(), 500);
}
