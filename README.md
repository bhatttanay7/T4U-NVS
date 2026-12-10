# T4U - Navsari

A tea discovery and chai companion web app for Navsari. Frontend: React, Vite, Tailwind CSS, React Router and Leaflet. Backend: Express and PostgreSQL (`pg`).

## Create a fresh PostgreSQL database

1. For local development on Windows, install PostgreSQL and pgAdmin using the official Windows installer. Keep the default port `5432`, set a password for the `postgres` database user, and leave the PostgreSQL service running. The local database server is the PostgreSQL service installed on your computer; it is separate from the website's Node server.
2. In pgAdmin, connect to the local server, right-click **Databases → Create → Database**, name it `nvs_t4u_db`, then save.
3. Select `nvs_t4u_db`, open **Tools → Query Tool**, open `server/schema.postgres.sql`, and execute the complete file. It creates the tables, indexes, menu defaults, and seeded Navsari directory. Run it once against the empty database.
4. In PowerShell, copy the example settings: `Copy-Item .env.example .env`. Set `PGPASSWORD` in `.env` to the password you chose for the PostgreSQL `postgres` user, use `PGSSL=false` locally, and replace `JWT_SECRET`, `MASTER_ADMIN_EMAIL`, and `MASTER_ADMIN_PASSWORD`. Keep `.env` private and do not commit it. Alternatively, configure `DATABASE_URL` with the full PostgreSQL connection URL; when set, it takes precedence over the individual `PG*` values.
5. From the project folder run `npm install`, then `npm run dev`. Open `http://localhost:5173`; check the database connection at `http://localhost:4000/api/health`.

For a live site, provision a managed PostgreSQL database and a Node.js web service with your hosting provider. Use the database's private/internal connection URL when the web service runs in the same provider network; otherwise use its external URL and restrict access to the web service if network rules are available. Run `server/schema.postgres.sql` once against the empty hosted database using the provider's SQL editor or `psql`. Add `DATABASE_URL`, `PGSSL=true` when the provider requires TLS, `JWT_SECRET`, `MASTER_ADMIN_EMAIL`, and `MASTER_ADMIN_PASSWORD` to the web service's private environment settings. Set build command `npm install && npm run build` and start command `npm start`; the app reads the port from `PORT`. Confirm `/api/health` responds after deployment. Uploaded images currently live under `server/uploads`; configure persistent storage or object storage before hosting on a service with an ephemeral filesystem.

## Deploy to Render

The root `render.yaml` is a Render Blueprint for the Node web service and a private PostgreSQL 18 database in Singapore. It links the service to the database with Render's internal connection string, generates `JWT_SECRET`, prompts for the Master Admin email and password, and mounts a persistent disk at `server/uploads` so user image uploads survive deploys. The web service, database, and upload disk use paid resources; review Render's current price estimate before applying the Blueprint. The database blocks external connections and accepts connections from Render's private network only.

1. Push this project to a GitHub repository. Do not commit `.env` or any other secrets.
2. In Render, choose **New + → Blueprint**, connect the repository, and select the branch to deploy. Render reads `render.yaml`; enter the existing Master Admin email and password when prompted. Save the Blueprint only after reviewing the paid resource estimate.
3. Wait for the web service's first deploy to finish. In that service's **Shell**, run `node server/setup-db.js` exactly once. This executes `server/schema.postgres.sql` against the new, empty PostgreSQL database and inserts the starter directory. Do not run it again on an initialized database because the schema intentionally creates tables directly.
4. Open the service's `onrender.com` URL and check `/api/health`, then try the main pages and an image upload. Keep database backups enabled before opening the site to users.

The Blueprint uses `PGSSL=false` because the linked connection is private to Render's network. For local development, keep using the local settings in `.env`; do not copy the hosted `DATABASE_URL` into source control. To change region, update both service and database together before creating the resources; Render does not allow changing a database's region after creation.

`server/schema.sql` and the numbered files in `server/migrations` are legacy MySQL scripts. Do not run them against PostgreSQL. This setup creates a fresh database; it does not import records from an old WAMP database.

For a production build, run `npm run build` and `npm start`; Express serves the built frontend and API on port 4000.

The tea finder, franchises and public directory can be browsed without signing in. Shop and member results load in pages. Sign in to send a tea request or submit a custom theme for review. Accepted requests become Friends on the Me page. Public theme submissions and owner-submitted shops need Admin or Master Admin approval. Decisions appear in the account holder's notifications. The Admin Panel sidebar contains Theme Approval, Approve Shop, Add Admin and Menu Master. Admins can set navbar order and page visibility for each account type. Custom colors remain private unless submitted and approved.

## Navsari location handling

The location picker supports manual listing search, map selection, and browser geolocation. The map is restricted to an approximate Navsari city bounding box; selected coordinates outside it are rejected in both browser and API. The same city check is enforced on shop detail, review, image and messaging endpoints. Browser geolocation requires the user's permission and generally requires localhost or HTTPS.

This boundary is an approximate rectangle for the prototype, not an official municipal boundary. Shop map pins use neighborhood-level coordinates while direction links search the full published address; use the directions link for precise routing. Update the bounds in `src/App.jsx` and `server/index.js` together if you have an authoritative Navsari city polygon. OpenStreetMap tiles require an internet connection.

## Before inviting the public

Listings and external ratings are imported from public sources; source links and rating counts are stored in the database. Public directory data can be stale or incomplete and the directories mix city and district listings, so review addresses before treating this as an exhaustive list. Ratings are snapshots, not live platform feeds. The franchise-page average is an equally weighted mean of the individual linked external scores shown beside it; it does not combine review counts. Review and image uploads require login. Registration stores bcrypt password hashes and uses signed sessions; profiles are discoverable only when the user opts in. Use HTTPS, a private JWT secret, moderation and backups before opening a public deployment.

Research sources used for these seeded listings include [Tea Post's official locator](https://teapost.in/store-locator/), [Patidar Rajwadi Chai's official branch list](https://patidarrajwadichai.com/branches/), [Justdial's Navsari tea stalls directory](https://www.justdial.com/Navsari/Tea-Stalls/nct-10853304), [Gujaratipedia's Navsari café ratings](https://gujaratipedia.com/navsari/cafes/), [Zomato's Tea Post listing](https://www.zomato.com/or/navsari/tea-post-1-navsari-locality), and [Swiggy's Navsari directory](https://www.swiggy.com/city/navsari/order-online). Local directory results include only listings whose published city/area details place them in Navsari/Vijalpore; district towns such as Vansda, Chikhli and Bilimora are excluded.

## Main routes

- `/` - home page
- `/find-tea` - tea stall search and map
- `/shop/:id` - shop details, reviews and photos
- `/find-company` - community directory and tea invitations
- `/franchises` - local franchise directory
- `/theme` - appearance settings
- `/me` - profile details, explored shops and friends
- `/notifications` - tea requests, theme decisions, shop reviews, owner replies and friend messages
- `/admin` - Admin Panel for theme reviews, admin accounts and Menu Master
