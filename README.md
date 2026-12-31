# LifePilot

**A private, offline Life OS for Android.**
Habits and streaks, tasks, mood, hydration, journal, a money tracker, weekly reviews and a 2027 roadmap, organised around six life pillars that each get their own dashboard.

Nothing leaves your phone: no account, no server, no internet permission. Your data is encrypted with a passcode only you know.

---

## Features

**Today**
- Daily quote and a progress ring for the habits due today
- Tasks with overdue flags
- Hydration tracker, mood check-in with a 7-day trend
- Smart tips from simple rules on your own data (weekly habit falling behind, low water, low mood trend, streaks, Sunday review)

**Habits and streaks**
- Daily habits and weekly habits ("3 times a week")
- Daily streaks and weekly streaks that only break when a week is truly missed
- 7-day activity strip on every habit

**Six pillar dashboards**

| Pillar | Dashboard highlights |
|---|---|
| 💰 Financial | Balance card with hide/show, available vs savings, income / spend / save, transactions, savings goals, spending by category, money lessons |
| 📚 Intellectual | Study-time tracker, subjects with resources and progress, "next learning stage" queue |
| 💪 Physical | Sleep, exercise and water trackers with 7-day charts |
| 🙏 Spiritual | Quiet-time tracker, weekly practices |
| 🤝 Social | Conversation tracker, communication skills path, weekly challenges |
| 💜 Emotional | Mood trend, gratitude tracker, emotional-intelligence path |

Every pillar also has an editable goal, a consistency score, weekly challenges that reset each Monday, and its own reflections.

**Journal, Plan and Review**
- Journal entries tagged by pillar
- Setup checklist, 7-day weekly review, 2027 quarterly roadmap, first-seven-days plan and streak rules

---

## Privacy and security

- **No internet permission.** The app cannot send your data anywhere. No analytics, no third-party scripts.
- **Encrypted at rest.** AES-256-GCM, with the key derived from your passcode using PBKDF2 (200,000 iterations). The passcode itself is never stored.
- **Lock screen.** PIN keypad (6+ digits) or a letters passcode. Wrong attempts trigger increasing waits. Auto-locks when you leave the app (immediately, 30 s, 5 min or 30 min).
- **Hidden from view.** Screenshots, screen recording and the recent-apps preview are blocked.
- **Locked-down shell.** The WebView can only load the app's own bundled files. Android cloud backup is disabled.
- **Encrypted backups.** Export and restore from Plan → Your data. Backups need your passcode too.

> ⚠️ If you forget your passcode, your data **cannot** be recovered. Export a backup now and then.

---

## Get the APK (free, no Android Studio)

GitHub builds the APK for you.

1. Push this repo to GitHub. The **Build LifePilot APK** workflow runs on every push, or run it by hand from the **Actions** tab.
2. When the run turns green, open it and download the **LifePilot-APK** artifact.
3. Extract it and install the `.apk` (Android may ask you to allow installs from your Files app or browser).
4. Open LifePilot and create your passcode.

### Optional: sign with your own key

Without a key, the APK is debug-signed and a newer build may refuse to install over an older one. To keep updates working, create a key once and save it as repository secrets:

```bash
keytool -genkeypair -keystore lifepilot.jks -alias lifepilot -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 lifepilot.jks
```

Repo → **Settings → Secrets and variables → Actions**, then add:

- `KEYSTORE_BASE64`: the output of the `base64` command
- `KEYSTORE_PASSWORD`: the password you chose (used for both the store and the key)

Keep the `.jks` file safe and never commit it. The `.gitignore` already blocks it.

---

## Project structure

```
app/
  src/main/
    assets/www/        The app: HTML, CSS and vanilla JS (no build step)
      store.js         On-device data layer and encryption
      lock.js          Passcode lock screen
      pillars.js       Pillar dashboards
      app.js           Screens, navigation and actions
    java/.../MainActivity.java   Hardened Android WebView shell
.github/workflows/build.yml      Free APK build on GitHub Actions
python-server/                   Original Flask + SQLite version of the same app
```

## Try the app in a browser

The web app runs on its own from `app/src/main/assets/www/`:

```bash
cd app/src/main/assets/www
python -m http.server 8000      # then open http://localhost:8000
```

Use `localhost`: the encryption needs a secure context.

## Python version

The original backend (Flask + SQLite) is kept in `python-server/`:

```bash
cd python-server
pip install flask
python app.py                   # then open http://localhost:5000
```

## Tech

Vanilla JavaScript, IndexedDB, Web Crypto API · Android WebView + `androidx.webkit` · Gradle · GitHub Actions · Flask + SQLite (Python version)
