import { getAccessToken } from '../auth/auth.js';

async function apiFetch(path, token) {
    const res = await fetch(`https://api.intra.42.fr${path}`, {
        headers: { Authorization: `Bearer ${token}` }
    });

    if (res.status === 401) throw new Error('NO_TOKEN');
    if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`API ${res.status}${body ? ' : ' + body.slice(0, 120) : ''}`);
    }
    return res.json();
}

export async function getMe() {
    const token = await getAccessToken();
    if (!token) throw new Error('NO_TOKEN');
    return apiFetch('/v2/me', token);
}

export async function getCorrectionsForUser(login, onProgress) {
    const token = await getAccessToken();
    if (!token) throw new Error('NO_TOKEN');

    let basePath;

    if (!login) {
        basePath = '/v2/me/scale_teams/as_corrected';
    } else {
        const users = await apiFetch(`/v2/users?filter[login]=${encodeURIComponent(login)}`, token);
        if (!users || users.length === 0) throw new Error(`Login not found: "${login}"`);
        basePath = `/v2/users/${users[0].id}/scale_teams/as_corrected`;
    }

    let all = [];
    let page = 1;
    const perPage = 100;

    while (true) {
        const url = `${basePath}?page[size]=${perPage}&page[number]=${page}&sort=-created_at`;
        const data = await apiFetch(url, token);

        if (!data || data.length === 0) break;

        all = all.concat(data);
        if (onProgress) onProgress(page, all.length);
        page++;

        await new Promise(r => setTimeout(r, 600));
    }

    return all;
}
