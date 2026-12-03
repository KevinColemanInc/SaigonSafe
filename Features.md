# SaigonSafe features and differences from Bitwarden

## Free authenticator codes

| Feature | What it does |
| --- | --- |
| Free TOTP generation and countdown | Generates and displays rotating authenticator codes from a saved login's authenticator key, including the expiry countdown, for signed-in free accounts. |
| Free TOTP copying | Enables copying verification codes from vault items without Premium, while retaining account, item-access, reprompt, and clipboard safeguards. |
| Free TOTP context-menu actions | Makes verification-code copying available through the browser's right-click menu for signed-in free accounts. |
| Free TOTP autofill | Fills verification-code fields without a Premium entitlement, including inline suggestions for eligible one-time-code inputs. Existing unlock, URI, frame, and navigation checks still apply. |
| Subscription-free authenticator workflow | Supports adding an authenticator key, capturing its QR code on supported browser surfaces, generating codes, copying, and autofilling as a free workflow. QR capture itself is inherited from upstream. |

## Free security analysis

| Feature | What it does |
| --- | --- |
| Local security page | Adds **Settings → Local security**, a free report showing the number of checked logins and links to items needing attention. |
| Local weak-password detection | Flags checked logins whose password-strength score is below 3. |
| Local reused-password detection | Finds passwords shared by more than one checked login. |
| Local insecure-website detection | Flags checked logins with a saved `http://` website address. |
| Offline-only report analysis | Computes Local security findings on the device with breach checking disabled. Passwords and report results are never uploaded or persisted by this report. |
| Permission-aware, account-aware reports | Excludes deleted, undecryptable, password-unreadable, and master-password-reprompt items. Clears previous findings when the account, unlock state, or vault contents change. Results contain item identifiers, names, and risk flags, without passwords. |
| Free Health details | Removes the Premium lock from Health's exposed, weak, and reused password detail pages for signed-in users who otherwise qualify for Health. The existing Health feature flag and account/organization eligibility checks remain. |

**Local security and Health are different reports.** Health retains upstream breach
checking and is not guaranteed to work entirely offline. Local security is the
offline-only option and covers only the eligible logins described above.

## Vault editing and password generation

| Feature | What it does |
| --- | --- |
| Automatic saving of existing items | Saves valid edits after three seconds without further changes. Applies to normal editing of existing browser vault items; new-item creation, passkey sessions, and single-action popouts retain manual saving. |
| Visible save status | Shows pending, saving, saved, or failed status in the editor, with accessible live announcements. |
| Save before closing the editor | The editor's Back/Close action attempts to save pending changes immediately and stays in the editor if validation or saving prevents completion. This does not guarantee a save when the browser or extension is forcibly closed. |
| Autosave retry and overlapping-edit handling | Retains edits after failures, allows retry with Save or another edit, serializes writes, and preserves newer input entered while a save is in progress. Existing ownership rules and restricted-write protections still apply. |
| Generate a password in place | Adds a refresh button beside the password field to generate and insert a password without opening the generator dialog. Uses the account's saved generator settings and policies and attempts to record the result in generator history. |
| Reliable notes display | Binds the notes textarea to the current item's value so switching items displays the correct notes. This is a display fix to the inherited notes feature. |

## Opening the vault, startup, and logout

| Feature | What it does |
| --- | --- |
| Full-height vault from the toolbar | Toolbar clicks open the vault in Chrome/Edge's side panel or Firefox's sidebar, replacing the default small toolbar popup. Browsers without a supported side pane open or focus a full vault tab. |
| Persistent pane behavior | Keeps the vault side panel available after autofill triage and clears temporary popup routes after special flows so subsequent toolbar clicks continue to open the full pane. |
| Immediate cached configuration | Browser foreground and background services use cached server settings, or conservative defaults, immediately while refreshing in the background. An unavailable server does not block startup waiting for configuration. |
| Cached vault before first sync completes | Allows cached items to render before the initial sync finishes, subject to existing encryption and unlock checks. Accounts without cached items still wait for the first sync before showing an empty vault. |
| Nonblocking initial sync | Runs the initial full sync independently of startup completion and notification-listener setup, reducing startup delays on slow or unavailable connections. |
| Configuration refresh on open and focus | Requests fresh server settings asynchronously when the extension pane opens or regains focus, even when the cache is still fresh. Concurrent requests within a configuration service share a refresh for the same account/server; failures retain cached settings. |
| Longer configuration cache interval | Changes the shared default configuration retrieval interval from one hour to 48 hours and removes the browser development build's five-second override. Explicit pane-open/focus refreshes still occur. |
| Forget remembered two-factor authentication on logout | Clears the logged-out account's remembered two-factor token, identified by email, so the remembered token cannot skip two-factor verification on the next login. |

## Subscription and promotion experience

| Feature | What it does |
| --- | --- |
| Subscription banners removed | Removes the vault's Premium spotlight and Settings' upgrade banner; the shared Premium upsell service no longer recommends an upgrade. |
| Upgrade chips and Health purchase button removed | Makes the shared Premium badge render no promotional chip or icon and removes Health's upgrade-to-view-passwords button. Server-gated features retain their actual access checks. |
| Cross-product settings promotions removed | Replaces the download-app and “More from Bitwarden” promotional entries in Settings with Local security. |
| Local tools replace purchase prompts | Redirects legacy Premium and cross-product promotion routes, plus browser Premium upgrade prompts, to Local security. That page explains which capabilities still require connected-server support. |

These changes do not fabricate a Premium entitlement or alter server billing state.
Attachments, Send/file sharing, archive, emergency access, and account recovery retain
their existing connected-server requirements and permissions.

## Inherited capabilities

Core vault encryption, synchronization, ordinary credential autofill, passkeys,
folders, vault item types, Webmapper, manual password generation, import/export,
and supported server-backed features come from Bitwarden. They are not separate
SaigonSafe additions unless a specific changed behavior is listed above. This
inventory does not imply that every browser customization is implemented in the
web, desktop, CLI, or mobile clients.
