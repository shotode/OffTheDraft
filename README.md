# Draft Night: put it online

This folder is a normal website: `index.html`, `style.css`, `script.js`, plus `backend.js` and
`firebase-config.js` which connect it to Firebase (Google's free database). It needs no build step.

## 1. Create the Firebase project (about 5 minutes)
1. Go to https://console.firebase.google.com and click **Add project**. Turn Google Analytics off.
2. **Build > Firestore Database > Create database.** Choose any location, then **Start in production mode**.
3. In Firestore open the **Rules** tab, replace everything with the contents of `firestore.rules`, and click **Publish**.
4. **Build > Authentication > Get started > Sign-in method > Anonymous > Enable > Save.**
5. **Project settings (gear icon) > General > Your apps > Web (`</>`).** Register an app with any name.
   Copy the `firebaseConfig` values it shows you.
6. Open `firebase-config.js` and paste the values over the `PASTE_...` placeholders. Save.

## 2. Host the folder (free, pick one)
- **Netlify (easiest):** go to https://app.netlify.com/drop and drag this whole folder onto the page.
  You get a link like `https://something.netlify.app`.
- **Cloudflare Pages / GitHub Pages:** upload the folder and publish it as a static site.
- **Firebase Hosting:** `npm i -g firebase-tools`, `firebase login`, `firebase init hosting` (public folder: `.`), `firebase deploy`.

After hosting, add your site's domain in Firebase: **Authentication > Settings > Authorized domains > Add domain**
(for example `something.netlify.app`). Without this, anonymous sign-in is refused and the page says it cannot connect.

## 3. First visit
1. Open `https://your-site/#moderator` and create the first account. **Do this before you share the link.**
   The first account is the owner and can add other moderators. Save the recovery code it offers (Link & Access).
2. Go to **Seeding & Settings**, set the title, theme, timer and the rest. Add captains and players.
3. Share the links from **Link & Access**:
   - `#captain`: captain side only (they enter their captain code)
   - `#drafting`: drafting board only
   - `#bracket`: bracket only

## Things to know
- **Security is light.** Anyone who opens the site is signed in anonymously and the rules let them read and write.
  The moderator login and captain codes are checked by the page, not by the server, so a technical person could
  bypass them. That is fine for a community event. For stronger protection the moderator login would need to move
  to real Firebase Authentication. Ask if you want that.
- **Photos and rank logos** are saved as small images inside the database. They are shrunk to 256px when added.
- **Free plan limits** (Firestore Spark): 50,000 reads and 20,000 writes per day. A draft with a few hundred viewers fits.
- **Auto-pick and the timer** run from the moderator's or the captain's open page, so keep the moderator page open.
- Your old data in the Claude version does not move over. Start fresh here, or re-enter captains and players.
