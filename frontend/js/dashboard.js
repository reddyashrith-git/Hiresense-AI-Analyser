/**
 * dashboard.js - Dashboard page logic: load stats, setup navigation.
 */

document.addEventListener('DOMContentLoaded', async () => {
    if (!checkAuth()) return;
    setupNavbar();

    // ── Load user's quick stats ──────────────────────────────────
    const data = await apiCall('/history');
    if (data.sessions) {
        const sessions = data.sessions;
        const totalSessions = sessions.length;
        const avgScore = totalSessions > 0
            ? Math.round(sessions.reduce((sum, s) => sum + s.overall_score, 0) / totalSessions)
            : 0;
        const interviewCount = sessions.filter(s => s.session_type === 'interview').length;
        const commCount = sessions.filter(s => s.session_type === 'communication').length;

        document.getElementById('stat-total').textContent = totalSessions;
        document.getElementById('stat-avg').textContent = avgScore;
        document.getElementById('stat-interviews').textContent = interviewCount;
        document.getElementById('stat-comm').textContent = commCount;
    }
});
