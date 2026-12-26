# Deploy NetPulse 5G

Website on **Netlify**, API on **Render**, database on **MongoDB Atlas**. All three have free plans. You do this once; after that every push to `main` redeploys.

```
Browser ──► Netlify (the website)
   │
   └──────► Render (the API) ──► MongoDB Atlas (accounts)
```

**Before you start**

- Your code must be on GitHub (this repository). Netlify and Render read it from there.
- Have these ready: a GitHub login, and free accounts on MongoDB Atlas, Render and Netlify (you can sign in to each with GitHub).
- Pick an **admin password** now: 12 or more characters, only letters and numbers is easiest. Write it down. You will type it once, in Render.

The order matters a little, because each side needs the other's address: **Atlas, then Render, then Netlify, then one change back on Render.** The dashboards change their wording over time, so if a button has a slightly different name, look for the closest one.

---

## 1. MongoDB Atlas (the database)

1. Go to <https://www.mongodb.com/cloud/atlas> and sign in.
2. Create a **project** (name it `netpulse`).
3. Click **Build a Database** (or **Create**), choose the **Free** plan (M0), choose a cloud region close to you, and click **Create**.
4. **Create a database user**: a user name such as `netpulse`, and a password. Click **Autogenerate Secure Password** and **copy it**. Click **Create User**.
5. **Network Access** (left menu) → **Add IP Address** → **Allow Access From Anywhere** (`0.0.0.0/0`) → **Confirm**.
   Render's free plan has no fixed address, so Atlas cannot be limited to one. Your protection is the long database password.
6. Back on **Database** (left menu) → **Connect** on your cluster → **Drivers**. Copy the connection string. It looks like:
   `mongodb+srv://netpulse:<password>@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority`
7. Edit it: replace `<password>` with the password from step 4, and add the database name `netpulse` after `.net/`:
   `mongodb+srv://netpulse:YOURPASSWORD@cluster0.abcde.mongodb.net/netpulse?retryWrites=true&w=majority`
   Keep this text. It is your `MONGO_URL`. If the password has symbols like `@` or `/`, replace the password with one that has only letters and numbers.

## 2. Render (the API)

1. Go to <https://render.com> and sign in with GitHub.
2. Click **New +** → **Blueprint**.
3. Connect your GitHub account if asked, and choose the **netpulse-5g** repository. Render reads [`render.yaml`](render.yaml) and shows one service, `netpulse-api`.
4. Render asks for three values that are never stored in Git:
   - `ADMIN_PASSWORD`: the admin password you picked.
   - `MONGO_URL`: the connection string from Atlas step 7.
   - `FRONTEND_URL`: type `https://placeholder.netlify.app` for now. You will fix it in step 4.
5. Click **Apply** (or **Deploy Blueprint**). Render builds and starts the API. The first build takes a few minutes.
6. When the service says **Live**, copy its address from the top of the page. It looks like `https://netpulse-api-xxxx.onrender.com`.
7. Open `https://netpulse-api-xxxx.onrender.com/api/health` in your browser. You should see:
   `{"status":"ok","database":"up", ...}`
   If `database` says `down`, check the Atlas steps (the password, and Network Access).

`JWT_SECRET` is made by Render for you. You do not need to set it.

**Optional, the AI in the Agent 5G chat:** in Render open your service, **Environment**, **Add Environment Variable**, key `GEMINI_API_KEY`, value: a free key from <https://aistudio.google.com/apikey>. Make a separate key for the live site, so you can delete it without touching anything else. Never put it in Git or in Netlify. Without a key the chat still works, with simple rules.

## 3. Netlify (the website)

1. Go to <https://app.netlify.com> and sign in with GitHub.
2. Click **Add new site** → **Import an existing project** → **GitHub**, and choose **netpulse-5g**.
3. The build settings are read from [`netlify.toml`](netlify.toml). Check they show: base directory `frontend`, publish directory `dist/frontend/browser`. Do not change them.
4. Open **Site configuration → Environment variables** (or **Add environment variables** on this screen) and add:
   - Key `API_URL`, value: your Render address from step 2.6, **without a slash at the end**, for example `https://netpulse-api-xxxx.onrender.com`.
5. Click **Deploy**. When it finishes, Netlify shows your website address, like `https://something-1234.netlify.app`.
   Optional: **Site configuration → Change site name** to get a nicer address. Use the final address below.

If the build fails with "API_URL is not set", the variable from step 4 is missing. Add it and use **Deploys → Trigger deploy**.

## 4. Tell the API which website may use it (back on Render)

The API only accepts browser requests from the website address you give it (this is called CORS).

1. In Render, open `netpulse-api` → **Environment**.
2. Change `FRONTEND_URL` to your Netlify address, with no slash and no path: `https://something-1234.netlify.app`.
   You can list more than one, separated by commas (for example a custom domain).
3. Click **Save, rebuild, and deploy** (or **Save Changes**). Wait until it is **Live** again.

## 5. Check that it works

Open your Netlify address, then:

- [ ] The start page loads. **View demo** opens the Overview with numbers.
- [ ] The top bar says **Live**. (It may say **Live (refreshing)**; that is fine, see below.)
- [ ] **Create account** works, and you can sign out and sign in again.
- [ ] Sign in as `admin` with your admin password. Open **Alarms**, start a fault, and watch **Overview** change.
- [ ] **KPIs → Download CSV** saves a file.
- [ ] Reload on a deep link such as `/kpis`: it still opens (Netlify sends every address to the app).

## Live updates on Render

The app prefers a live stream from the API (server-sent events). The browser talks to Render **directly** for the stream; it does not go through Netlify, because Netlify's proxy cuts long connections.

What is done so the stream survives Render's proxy:

- The API sends `X-Accel-Buffering: no` and `Cache-Control: no-transform`, so proxies do not hold the stream back.
- It sends a data update every 5 seconds and a heartbeat line every 15 seconds, so idle timeouts do not close it.
- The browser watches the stream. If it fails twice, or goes silent for 12 seconds, the app **falls back to asking `/api/overview` every 5 seconds**, and the top bar says **Live (refreshing)**. It tries the stream again about every minute, and switches back when it works.

So live updates keep working either way. The only difference is a delay of up to 5 seconds.

**Free plan notes (Render)**

- A free service **sleeps after 15 minutes without requests** and takes about a minute to wake up. The first visit after a pause is slow. A quiet stream does not count as traffic. While someone has the app open, the app's own requests keep it awake.
- Free instance hours are limited per month.
- Demo alarms and history live in memory, so they reset whenever the service restarts or wakes up. Accounts are in Atlas and are kept.

I could not test on the real Render from here. The stream, the headers, the heartbeat and the fallback are covered by automated tests, and the Docker setup checks the stream through nginx. If **Live (refreshing)** shows on Render, the stream is being held back there and the fallback is doing its job.

## Troubleshooting

| What you see | Why, and what to do |
|---|---|
| Browser console says "blocked by CORS policy" | `FRONTEND_URL` on Render does not exactly match your Netlify address. No slash at the end, no path, `https`. Fix it and redeploy. |
| Console says the request "violates the Content Security Policy" | Your API is not on `onrender.com`. Edit `connect-src` in [`netlify.toml`](netlify.toml) to include its address, and push. |
| `/api/health` says `database: "down"` (503) | Atlas: wrong password in `MONGO_URL`, or Network Access does not allow `0.0.0.0/0`. |
| Render deploy fails and the log says `FRONTEND_URL is required` or `ADMIN_PASSWORD must be at least 12` | A value is missing or too short. Fix it under **Environment**. |
| "Can't reach the server" on the website | `API_URL` on Netlify is wrong, or the Render service is asleep. Wait a minute and retry. Then check `API_URL` and trigger a new Netlify deploy (it is read at build time). |
| Sign-in says "Too many attempts" | The login limit is 10 per minute per visitor. Wait a minute. |
| You forgot the admin password | Change `ADMIN_PASSWORD` on Render. The API sets the new password when it restarts. |

## Keeping it safe

- `.env` files are never committed. Secrets live only in Render's and Netlify's dashboards.
- Change `ADMIN_PASSWORD` if you shared it. Use a different one from any other account.
- Anyone can sign up for a normal user account on a public site. Users can only view and download demo data.
