# Orbit | Mini social post application

Orbit is a responsive public feed inspired by the TaskPlanet Social page. It uses React, Vite, plain CSS, Node.js, Express and MongoDB. Readers can browse without an account. Sign up and then log in to publish, like or comment.

## Run locally

Use Node.js 24 with npm. Choose one database option.

**Local MongoDB** — Start MongoDB Community on 127.0.0.1 port 27017. Open the extracted Orbit folder. Double-click Start-Windows.cmd or run the following in a terminal.

    node setup.mjs

**Atlas** — Create the cluster and database user as described below. Allow your current development IP. In the Orbit folder run the setup command, edit MONGODB_URI in backend/.env to use the Atlas driver connection string, save, then start the app.

    node setup.mjs --setup-only
    node setup.mjs

Setup installs missing dependencies and creates a random local signing secret on the first run. It preserves an existing .env. Open http://localhost:5173 and check http://localhost:5000/health for the API. Stop both with Ctrl+C. For separate terminals, run npm start in backend and npm run dev in frontend after setup. Use localhost consistently because the allowed origin must match.

### Optional sample feed

An empty database starts with no posts. To preview four fictional posts and an AI-generated landscape image, run the following from Orbit **before signing up**. This writes to the configured database, refuses nonempty databases and creates sample authors who cannot sign in. Skip this for a clean submission and create two real test accounts.

    node setup.mjs --setup-only
    npm --prefix backend run seed
    node setup.mjs

## Publish

1. **GitHub** — Make a new empty public repository named orbit-social. From the extracted Orbit folder, run the commands below after replacing YOUR_USERNAME. The repository root should contain frontend, backend and render.yaml. Check the staged list before committing. Never commit .env, Atlas connection details or tokens.

       git init -b main
       git add .
       git status --short
       git commit -m "Build Orbit social feed with React, Express and MongoDB"
       git remote add origin https://github.com/YOUR_USERNAME/orbit-social.git
       git push -u origin main

2. **MongoDB Atlas** — Create a free cluster. Create a database user with readWrite access to the orbit database. Copy the Node.js driver URI and substitute the username and URL-encoded password. Store it only on the backend. Allow the Render service's outbound IP ranges under Atlas Network Access. If the service must be created first, add its ranges after creation and retry the deployment.
3. **Vercel** — Import the repository. Choose frontend as Root Directory, Vite, Node 24, npm run build and dist. Deploy to obtain the production origin. The feed will need the API URL in step 5.
4. **Render** — Create a Blueprint using render.yaml from the repository. Supply MONGODB_URI and CLIENT_URL. CLIENT_URL must be the exact Vercel production origin including https, without a trailing slash or path. The blueprint generates JWT_SECRET. For manual creation, choose a Node web service with root backend, build npm ci, start npm start, health path /health, NODE_VERSION 24, DB_NAME orbit and the same two variables. Set JWT_SECRET manually with the result of the command below. Render supplies PORT. Check that /health returns {"ok":true}.

       node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"

5. **Connect Vercel** — Set VITE_API_URL in the frontend production environment to the Render service origin including https, without /api. Redeploy the frontend. Avoid placing any secret in a VITE variable.
6. **Final check** — Open the public frontend in a regular and private browser window. Create separate accounts. Publish text only, image only and both. Confirm the guest feed works after logout. Like and comment from the other account. Click the like total to verify names. Refresh and verify persistence. Check both public URLs without your GitHub login. Submit the requested links in the employer's form.

## Implementation notes

- The users collection holds username, normalized handle, email, salt and scrypt password digest. Unique indexes protect email and handle. Login issues a seven-day signed token, stored in sessionStorage. Logout clears the local session.
- The posts collection stores author, text, optional WebP bytes, usernames of likers and embedded comments with author and time. Usernames are immutable. MongoDB atomic updates keep likes unique and maintain counts for sorting.
- GET /posts returns eight items plus a cursor. Use before for the next page, sort=likes or sort=comments for ranked feeds, author or liked for username filters. Compound indexes and an ID tie-breaker avoid large offsets. Ranking can shift during live activity.
- GET /posts/:id/image serves images separately. JPEG, PNG and WebP inputs up to 4 MB and 32 megapixels are re-encoded at up to 1440 pixels on the longest side. Text is limited to 2,000 characters and comments to 500.
- POST /auth/signup and POST /auth/login are public. POST /posts, PUT /posts/:id/like with a boolean liked, and POST /posts/:id/comments require a bearer token. GET /events streams updates to connected browsers on one API instance.
- This is a small assignment app. Embedded comments and likes are bounded by MongoDB document limits. Multiple server instances would require a shared event channel. Public uploads are visible to everyone. Keep test content non-sensitive.

## Verification

Run npm --prefix frontend run build. With local MongoDB running, run npm --prefix backend test. The integration test uses port 5189 and creates and drops a uniquely named local test database. It does not use Atlas. It checks authentication, invalid input, all post formats, duplicate likes, comments, pagination in three orders and the two collection names.
