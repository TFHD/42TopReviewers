const CLIENT_ID    = import.meta.env.VITE_CLIENT_ID;
const REDIRECT_URI = chrome.identity.getRedirectURL();
const PROXY_URL    = "https://42-top-reviewers-proxy.vercel.app/api/token";

async function doOAuthLogin() {
    const authURL =
        `https://api.intra.42.fr/oauth/authorize?` +
        `client_id=${CLIENT_ID}&` +
        `redirect_uri=${encodeURIComponent(REDIRECT_URI)}&` +
        `response_type=code&scope=public`;

    return new Promise((resolve, reject) => {
        chrome.identity.launchWebAuthFlow({ url: authURL, interactive: true }, async (responseUrl) => {
            if (chrome.runtime.lastError) {
                return reject(new Error(chrome.runtime.lastError.message));
            }
            if (!responseUrl) return reject(new Error("No responseUrl"));

            const code = new URL(responseUrl).searchParams.get("code");
            if (!code) return reject(new Error("No code in the redirect URL"));

            try {
                const tokenRes = await fetch(PROXY_URL, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ code, redirect_uri: REDIRECT_URI })
                });

                if (!tokenRes.ok) {
                    const errText = await tokenRes.text();
                    return reject(new Error(`Token exchange failed (${tokenRes.status}): ${errText}`));
                }

                const tokenData = await tokenRes.json();

                if (!tokenData.access_token) {
                    return reject(new Error(`No access_token: ${JSON.stringify(tokenData)}`));
                }

                const expiresIn = tokenData.expires_in || 7200;
                const expiry = Date.now() + expiresIn * 1000 - 60000;

                await chrome.storage.local.set({
                    access_token: tokenData.access_token,
                    token_expiry: expiry
                });

                resolve();
            } catch (err) {
                reject(err);
            }
        });
    });
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === "LOGIN") {
        doOAuthLogin()
        .then(() => sendResponse({ success: true }))
        .catch(err => sendResponse({ success: false, error: err.message }));
        return true;
    }
});

chrome.runtime.onInstalled.addListener(() => {
    console.log("42TopReviewers installed");
});
