# Privacy Policy — 42 Top Reviewers

_Last updated: May 10, 2026_

## Overview

42 Top Reviewers is a Chrome extension that displays the leaderboard of correctors for a student at 42 school, directly on their 42 Intra profile page.

## Data Collection

**This extension does not collect, store, or transmit any personal data.**

The extension only:
- Asks the user to authenticate with their 42 Intra account via OAuth 2.0
- Fetches evaluation data from the official 42 API on behalf of the authenticated user
- Displays the results locally in the browser

## Authentication

The OAuth access token obtained during login is stored **locally on the user's device** using `chrome.storage.local`. It is never sent to any third-party server other than `api.intra.42.fr` (the official 42 API) and `42-top-reviewers-proxy.vercel.app` (a secure proxy used solely to perform the OAuth token exchange without exposing the client secret).

## Third-Party Services

- **42 Intra API** (`api.intra.42.fr`): used to fetch evaluation data. Subject to [42's terms of service](https://api.intra.42.fr).
- **Vercel proxy** (`42-top-reviewers-proxy.vercel.app`): used only during login to exchange the OAuth authorization code for an access token. No user data is stored on this server.

## Data Sharing

No user data is sold, shared, or transferred to any third party.

## Contact

For any questions regarding this privacy policy, please open an issue on the GitHub repository.
