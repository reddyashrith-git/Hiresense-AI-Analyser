/**
 * utils.js - Shared utilities for API calls, toast notifications, theme toggle, and auth checks.
 */

// ── API Base URL ─────────────────────────────────────────────────
const API_BASE = window.location.origin + '/api';

// ── Token Management ─────────────────────────────────────────────
function getToken() {
    return localStorage.getItem('access_token');
}

function getRefreshToken() {
    return localStorage.getItem('refresh_token');
}

function setTokens(access, refresh) {
    localStorage.setItem('access_token', access);
    if (refresh) localStorage.setItem('refresh_token', refresh);
}

function clearTokens() {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user');
}

function getUser() {
    try {
        return JSON.parse(localStorage.getItem('user'));
    } catch {
        return null;
    }
}

function setUser(user) {
    localStorage.setItem('user', JSON.stringify(user));
}

// ── API Call Wrapper ─────────────────────────────────────────────
async function apiCall(endpoint, method = 'GET', body = null, isFormData = false) {
    const headers = {};
    const token = getToken();
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    if (!isFormData) {
        headers['Content-Type'] = 'application/json';
    }

    const options = { method, headers };
    if (body) {
        options.body = isFormData ? body : JSON.stringify(body);
    }

    try {
        const response = await fetch(`${API_BASE}${endpoint}`, options);

        // Handle token expiry - try refresh
        if (response.status === 401) {
            const refreshed = await tryRefreshToken();
            if (refreshed) {
                headers['Authorization'] = `Bearer ${getToken()}`;
                const retryResponse = await fetch(`${API_BASE}${endpoint}`, { method, headers, body: options.body });
                return await retryResponse.json();
            } else {
                clearTokens();
                window.location.href = '/index.html';
                return { error: 'Session expired. Please log in again.' };
            }
        }

        return await response.json();
    } catch (error) {
        console.error(`[API] ${method} ${endpoint} failed:`, error);
        return { error: 'Network error. Please check your connection.' };
    }
}

async function tryRefreshToken() {
    const refreshToken = getRefreshToken();
    if (!refreshToken) return false;

    try {
        const response = await fetch(`${API_BASE}/auth/refresh`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${refreshToken}`,
                'Content-Type': 'application/json'
            }
        });
        if (response.ok) {
            const data = await response.json();
            setTokens(data.access_token, null);
            return true;
        }
    } catch (e) {
        console.error('[Auth] Token refresh failed:', e);
    }
    return false;
}

// ── Auth Check ───────────────────────────────────────────────────
function checkAuth() {
    const token = getToken();
    if (!token) {
        window.location.href = '/index.html';
        return false;
    }
    return true;
}

// ── Logout ───────────────────────────────────────────────────────
async function logout() {
    try {
        await apiCall('/auth/logout', 'POST');
    } catch (e) {
        // Ignore errors on logout
    }
    clearTokens();
    window.location.href = '/index.html';
}

// ── Toast Notification System ────────────────────────────────────
function showToast(message, type = 'info', duration = 4000) {
    let container = document.querySelector('.toast-container');
    if (!container) {
        container = document.createElement('div');
        container.className = 'toast-container';
        document.body.appendChild(container);
    }

    const icons = {
        success: '✓',
        error: '✕',
        info: 'ℹ',
        warning: '⚠'
    };

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<span>${icons[type] || 'ℹ'}</span><span>${message}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('toast-exit');
        toast.addEventListener('animationend', () => toast.remove());
    }, duration);
}

// ── Theme Toggle ─────────────────────────────────────────────────
function initTheme() {
    const saved = localStorage.getItem('theme') || 'dark';
    document.documentElement.setAttribute('data-theme', saved);
}

function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
}

// ── Loading Overlay ──────────────────────────────────────────────
function showLoading(text = 'Processing...') {
    let overlay = document.getElementById('loading-overlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'loading-overlay';
        overlay.className = 'loading-overlay';
        overlay.innerHTML = `
            <div class="spinner"></div>
            <p class="loading-text">${text}</p>
            <div class="loading-progress">
                <div class="loading-progress-bar"></div>
            </div>
        `;
        document.body.appendChild(overlay);
    } else {
        overlay.querySelector('.loading-text').textContent = text;
        overlay.style.display = 'flex';
    }
}

function hideLoading() {
    const overlay = document.getElementById('loading-overlay');
    if (overlay) overlay.style.display = 'none';
}

// ── Navigation Helper ────────────────────────────────────────────
function setupNavbar() {
    const user = getUser();
    const userNameEl = document.getElementById('user-name');
    if (userNameEl && user) {
        userNameEl.textContent = user.username || 'User';
    }
}

// ── Score Color Helper ───────────────────────────────────────────
function getScoreColor(score) {
    if (score >= 80) return 'var(--success)';
    if (score >= 60) return 'var(--warning)';
    if (score >= 40) return 'var(--warning-light)';
    return 'var(--danger)';
}

// ── Date Formatter ───────────────────────────────────────────────
function formatDate(isoString) {
    const date = new Date(isoString);
    return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// ── Initialize theme on load ─────────────────────────────────────
initTheme();
