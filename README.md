<img src="assets/icon.svg" width="64" height="64" alt="">

# Norguard: Uncharted Lands

Cross-OS 2-5 player live multiplayer browser game inspired by *Northgard: Uncharted Lands*.

## Free Online Deployment (GitHub Pages + Render)

Both services below have a **free tier** with no cost to play with friends.

### 1. Deploy the Multiplayer WebSocket Server (Render Free)
1. Sign in at [render.com](https://render.com) with GitHub.
2. Click **New +** -> **Blueprint** and select this repository (`render.yaml` is already configured).
3. Deploy `norguard-server` (Free plan).
4. Once live, copy your service URL (for example `https://norguard-server.onrender.com`). Its WebSocket address is:
   ```
   wss://norguard-server.onrender.com
   ```
   *(The app also auto-converts `https://` to `wss://`. Note: Render's free tier sleeps after ~15 minutes of inactivity, so the first connection can take ~30-50 seconds to wake up.)*

### 2. Deploy the Frontend (GitHub Pages)
1. Open your GitHub repository **Settings** -> **Secrets and variables** -> **Actions** -> **Variables** tab.
2. Create a new repository variable:
   - Name: `VITE_WS_URL`
   - Value: `wss://norguard-server.onrender.com` (your Render URL from step 1)
3. Open **Settings** -> **Pages** and set **Source** to **GitHub Actions**.
4. Push to `main` (or trigger **Actions** -> **Deploy Web to GitHub Pages** -> **Run workflow**).
5. Your game will be live at:
   ```
   https://<your-username>.github.io/norguard/
   ```

You can also override the server at any time in the Online Room **Server Address** box, or share a direct link with `?server=wss://your-server.example.com`.

## Local Development

```bash
npm install
npm run build
npm run dev:server   # ws://localhost:4000
npm run dev:web      # http://localhost:5173
```

Run checks and tests:

```bash
npm run typecheck
npm test
```
