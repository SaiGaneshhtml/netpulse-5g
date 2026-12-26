# NetPulse 5G

Copy this file into the "guides" folder of Agent 5G. The AI searches it when something breaks.

## How the parts fit together

The browser opens the website (service `web`, nginx on port 8080). The website sends everything under `/api` to the backend (service `backend`, Node and Express on port 3000). The backend keeps accounts in MongoDB (service `mongo`). The network data on screen comes from a simulator inside the backend, not from MongoDB, so with the database down people who are already signed in still see data, but nobody can sign in with an account.

## Demo faults are not real problems

NetPulse simulates network faults such as "server overheats" or "radio goes down". They are part of the demo, only appear on the website, and never stop a container.

## JWT_SECRET

The backend signs login tokens with this setting. It must have at least 32 characters. If it is shorter, the backend writes "JWT_SECRET must be at least 32 characters" and closes, again and again. A restart does not help. Put a longer value in the `.env` file of NetPulse and create the backend container again. Everybody has to sign in again after a change.

## ADMIN_PASSWORD

The password of the admin account, at least 12 characters. If it is shorter, the backend writes "ADMIN_PASSWORD must be at least 12 characters" and closes. Change it in the `.env` file and create the backend container again.

## Website container closes with exit code 127

The log says "/docker-entrypoint.d/40-config.sh: not found", although the file is there. The script has Windows line endings, so Linux looks for a program that does not exist. A restart does not help. This happened when Git on Windows changed the line endings. Get the newest version of NetPulse, which has a `.gitattributes` file against this, clone it again, and build the website image again.

## Accounts and data

Accounts are kept in the Docker volume `netpulse-data`, so starting or restarting the database container does not lose them. Alarms and charts are kept in the memory of the backend and start fresh after a restart. `docker compose down -v` deletes the accounts.
