/**
 * auth.js - Login and Signup form logic with real-time validation.
 */

document.addEventListener('DOMContentLoaded', () => {
    // If already logged in, redirect to dashboard
    if (getToken() && getUser()) {
        window.location.href = '/dashboard.html';
        return;
    }

    // ── Tab switching ────────────────────────────────────────────
    const tabs = document.querySelectorAll('.auth-tab');
    const forms = document.querySelectorAll('.auth-form');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const target = tab.dataset.tab;
            tabs.forEach(t => t.classList.remove('active'));
            forms.forEach(f => f.classList.remove('active'));
            tab.classList.add('active');
            document.getElementById(`${target}-form`).classList.add('active');
        });
    });

    // ── Password strength indicator ──────────────────────────────
    const signupPassword = document.getElementById('signup-password');
    const strengthBar = document.querySelector('.password-strength-bar');

    if (signupPassword) {
        signupPassword.addEventListener('input', () => {
            const val = signupPassword.value;
            let strength = 0;
            if (val.length >= 8) strength++;
            if (/[A-Z]/.test(val)) strength++;
            if (/[a-z]/.test(val)) strength++;
            if (/[0-9]/.test(val)) strength++;
            if (/[^A-Za-z0-9]/.test(val)) strength++;

            strengthBar.className = 'password-strength-bar';
            if (strength <= 1) strengthBar.classList.add('strength-weak');
            else if (strength === 2) strengthBar.classList.add('strength-fair');
            else if (strength === 3 || strength === 4) strengthBar.classList.add('strength-good');
            else if (strength === 5) strengthBar.classList.add('strength-strong');
        });
    }

    // ── Signup Form ──────────────────────────────────────────────
    const signupForm = document.getElementById('signup-form-el');
    if (signupForm) {
        signupForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const username = document.getElementById('signup-username').value.trim();
            const email = document.getElementById('signup-email').value.trim();
            const password = signupPassword.value;

            // Client-side validation
            if (!username || username.length < 3) {
                showToast('Username must be at least 3 characters.', 'error');
                return;
            }
            if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                showToast('Please enter a valid email address.', 'error');
                return;
            }
            if (password.length < 8) {
                showToast('Password must be at least 8 characters.', 'error');
                return;
            }
            if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
                showToast('Password must include uppercase, lowercase, number, and symbol.', 'error');
                return;
            }

            const btn = signupForm.querySelector('button[type="submit"]');
            btn.disabled = true;
            btn.innerHTML = '<div class="spinner" style="width:20px;height:20px;border-width:2px;"></div> Creating account...';

            const data = await apiCall('/auth/signup', 'POST', { username, email, password });

            if (data.error) {
                showToast(data.error, 'error');
                btn.disabled = false;
                btn.textContent = 'Create Account';
            } else {
                setTokens(data.access_token, data.refresh_token);
                setUser(data.user);
                showToast('Account created successfully!', 'success');
                setTimeout(() => { window.location.href = '/dashboard.html'; }, 500);
            }
        });
    }

    // ── Login Form ───────────────────────────────────────────────
    const loginForm = document.getElementById('login-form-el');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const email = document.getElementById('login-email').value.trim();
            const password = document.getElementById('login-password').value;

            if (!email) {
                showToast('Please enter your email.', 'error');
                return;
            }
            if (!password) {
                showToast('Please enter your password.', 'error');
                return;
            }

            const btn = loginForm.querySelector('button[type="submit"]');
            btn.disabled = true;
            btn.innerHTML = '<div class="spinner" style="width:20px;height:20px;border-width:2px;"></div> Logging in...';

            const data = await apiCall('/auth/login', 'POST', { email, password });

            if (data.error) {
                showToast(data.error, 'error');
                btn.disabled = false;
                btn.textContent = 'Log In';
            } else {
                setTokens(data.access_token, data.refresh_token);
                setUser(data.user);
                showToast('Welcome back!', 'success');
                setTimeout(() => { window.location.href = '/dashboard.html'; }, 500);
            }
        });
    }
});
