# Snaplet

A free online photo booth. Pick a background, snap your photos with a countdown, and download your photo strip. No account. No watermark.

## Features

- Create a room and share the link or room code
- Live video preview before each shot
- Synchronized countdown, so every photo is taken at the same moment
- Choose a strip background, or upload your own
- Download your finished photo strip as an image
- Works on desktop and mobile

## Tech Stack

- [React](https://react.dev) + [Vite](https://vite.dev)
- [React Router](https://reactrouter.com)
- [Firebase Firestore](https://firebase.google.com/docs/firestore) for room state and signaling
- WebRTC for live video
- Canvas API for composing the photo strip
- [Flaticon UIcons](https://www.flaticon.com/uicons) for icons

## Getting Started

```bash
git clone https://github.com/giansandrexx/Snaplet.git
cd Snaplet
npm install
npm run dev
```

Open the local URL that Vite prints (usually `http://localhost:5173`).

> The camera only works on `https://` or `localhost`. To test on a phone, use a deployed link or a tunnel such as ngrok.

## Firebase Setup

1. Create a project in the [Firebase console](https://console.firebase.google.com).
2. Add a Web app and copy its config.
3. Create a Firestore database.
4. Paste the config into `src/firebase.js`:

```js
const firebaseConfig = {
  apiKey: "...",
  authDomain: "...",
  projectId: "...",
  storageBucket: "...",
  messagingSenderId: "...",
  appId: "...",
};
```

Make sure your Firestore rules allow reads and writes on the `rooms` collection.

## Deploy to Vercel

1. Push the repo to GitHub.
2. Import it at [vercel.com](https://vercel.com). Vercel detects Vite automatically.
3. Keep a `vercel.json` in the project root so room links work after a refresh:

```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

## Project Structure

```
src/
  assets/          images and logo
  components/      shared components (StepHeader)
  lib/             helpers (room codes, strip composer)
  pages/           Home, CreatingRoom, Room
  firebase.js      Firebase config
  index.css        styles
  cursor.css       custom cursors
  main.jsx         app entry and routes
```

## Scripts

| Command           | Description              |
| ----------------- | ------------------------ |
| `npm run dev`     | Start the dev server     |
| `npm run build`   | Build for production     |
| `npm run preview` | Preview the build locally |