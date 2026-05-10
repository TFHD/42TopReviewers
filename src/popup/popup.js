import { getAccessToken } from '../auth/auth.js';

const statusEl  = document.getElementById('status');
const statusDot = document.getElementById('statusDot');
const loginBtn  = document.getElementById('loginBtn');
const logoutBtn = document.getElementById('logoutBtn');
const hintEl    = document.getElementById('hint');

function setStatus(msg, ok = false) {
    statusEl.textContent = msg;
    statusEl.className = 'status-text' + (ok ? ' ok' : '');
    statusDot.className = 'status-dot' + (ok ? ' connected' : '');
}

async function checkAuth() {
    const token = await getAccessToken();
    if (token) {
        setStatus('Connected');
        loginBtn.style.display = 'none';
        logoutBtn.style.display = 'block';
        hintEl.style.display = 'block';
    } else {
        setStatus('Not connected');
        loginBtn.style.display = 'block';
        logoutBtn.style.display = 'none';
        hintEl.style.display = 'none';
    }
}

loginBtn.addEventListener('click', async () => {
    loginBtn.disabled = true;
    setStatus('Authentication in progress...');
    try {
        const response = await chrome.runtime.sendMessage({ type: 'LOGIN' });
        if (!response?.success) throw new Error(response?.error || 'Unknown error');
        await checkAuth();
    } catch (err) {
        setStatus('Error: ' + err.message);
        loginBtn.disabled = false;
    }
});

logoutBtn.addEventListener('click', async () => {
    await chrome.storage.local.clear();
    await checkAuth();
});

checkAuth();
