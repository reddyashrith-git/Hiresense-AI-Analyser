/**
 * history.js - Fetch and display past session history with progress chart.
 */

document.addEventListener('DOMContentLoaded', async () => {
    if (!checkAuth()) return;
    setupNavbar();
    await loadHistory();
});

async function loadHistory() {
    showLoading('Loading your history...');
    const data = await apiCall('/history');
    hideLoading();

    if (data.error) {
        showToast(data.error, 'error');
        return;
    }

    const sessions = data.sessions || [];
    renderProgressChart(sessions);
    renderHistoryList(sessions);
}

function renderHistoryList(sessions) {
    const container = document.getElementById('history-list');
    if (!container) return;

    if (sessions.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="icon">📋</div>
                <h3>No sessions yet</h3>
                <p>Complete an interview or communication session to see your history here.</p>
                <a href="/dashboard.html" class="btn btn-primary mt-3">Start a Session</a>
            </div>
        `;
        return;
    }

    container.innerHTML = sessions.map(session => {
        const isInterview = session.session_type === 'interview';
        const icon = isInterview ? '🎤' : '🗣️';
        const typeClass = isInterview ? 'interview' : 'communication';
        const title = isInterview
            ? `Interview: ${session.job_role || 'General'}`
            : 'Communication Assessment';
        const color = getScoreColor(session.overall_score);

        return `
            <div class="history-item animate-in" onclick="viewSession(${session.id})">
                <div class="history-item-icon ${typeClass}">${icon}</div>
                <div class="history-item-info">
                    <div class="history-item-title">${title}</div>
                    <div class="history-item-meta">
                        ${formatDate(session.created_at)}
                        ${session.duration_seconds ? ` · ${Math.round(session.duration_seconds / 60)} min` : ''}
                    </div>
                </div>
                <div class="history-item-score" style="color: ${color}">
                    ${Math.round(session.overall_score)}<span style="font-size: 0.6em; color: var(--text-tertiary)">/100</span>
                </div>
            </div>
        `;
    }).join('');
}

async function viewSession(sessionId) {
    showLoading('Loading session details...');
    const data = await apiCall(`/history/${sessionId}`);
    hideLoading();

    if (data.error) {
        showToast(data.error, 'error');
        return;
    }

    // Store and redirect to scorecard
    localStorage.setItem('lastScorecard', JSON.stringify(data.session));
    window.location.href = '/scorecard.html';
}

// ── Progress Chart (Canvas) ──────────────────────────────────────
function renderProgressChart(sessions) {
    const canvas = document.getElementById('progress-chart');
    if (!canvas || sessions.length < 2) {
        const chartContainer = document.getElementById('chart-section');
        if (chartContainer && sessions.length < 2) {
            chartContainer.innerHTML = `
                <div class="glass-card text-center" style="padding: 2rem;">
                    <p class="text-secondary">Complete at least 2 sessions to see your progress chart.</p>
                </div>
            `;
        }
        return;
    }

    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = 250 * dpr;
    canvas.style.height = '250px';
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = 250;
    const padding = { top: 30, right: 30, bottom: 40, left: 50 };
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;

    // Take last 20 sessions, reversed to chronological order
    const recent = sessions.slice(0, 20).reverse();
    const scores = recent.map(s => s.overall_score);
    const maxScore = 100;

    // Clear
    ctx.clearRect(0, 0, width, height);

    // Grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
        const y = padding.top + (chartHeight / 4) * i;
        ctx.beginPath();
        ctx.moveTo(padding.left, y);
        ctx.lineTo(width - padding.right, y);
        ctx.stroke();

        // Labels
        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.font = '11px Inter';
        ctx.textAlign = 'right';
        ctx.fillText(Math.round(maxScore - (maxScore / 4) * i), padding.left - 8, y + 4);
    }

    if (scores.length < 2) return;

    // Plot line
    const stepX = chartWidth / (scores.length - 1);

    // Gradient fill under line
    const gradient = ctx.createLinearGradient(0, padding.top, 0, height - padding.bottom);
    gradient.addColorStop(0, 'rgba(124, 58, 237, 0.3)');
    gradient.addColorStop(1, 'rgba(124, 58, 237, 0)');

    // Fill area
    ctx.beginPath();
    ctx.moveTo(padding.left, height - padding.bottom);
    scores.forEach((score, i) => {
        const x = padding.left + stepX * i;
        const y = padding.top + chartHeight * (1 - score / maxScore);
        if (i === 0) ctx.lineTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.lineTo(padding.left + stepX * (scores.length - 1), height - padding.bottom);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    // Draw line
    ctx.beginPath();
    scores.forEach((score, i) => {
        const x = padding.left + stepX * i;
        const y = padding.top + chartHeight * (1 - score / maxScore);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = '#7c3aed';
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Data points
    scores.forEach((score, i) => {
        const x = padding.left + stepX * i;
        const y = padding.top + chartHeight * (1 - score / maxScore);

        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#7c3aed';
        ctx.fill();
        ctx.strokeStyle = '#0a0a1a';
        ctx.lineWidth = 2;
        ctx.stroke();
    });

    // X-axis labels (dates)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.font = '10px Inter';
    ctx.textAlign = 'center';
    recent.forEach((session, i) => {
        if (i % Math.ceil(scores.length / 6) === 0 || i === scores.length - 1) {
            const x = padding.left + stepX * i;
            const date = new Date(session.created_at);
            ctx.fillText(date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), x, height - 10);
        }
    });
}
