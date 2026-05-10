export async function getAccessToken() {
    const data = await chrome.storage.local.get(["access_token", "token_expiry"]);

    if (data.access_token && data.token_expiry > Date.now())
        return data.access_token;
    return null;
}
