# School ERP

A school portal that runs on a Windows PC in the school, works without internet, and can be opened to the internet from
the admin screen. The full specification is in [school-erp-windows-cloudflare-prd.md](school-erp-windows-cloudflare-prd.md).
Phase 1 is built: the server stack, database, sign-in and the internet gateway.

## Set up on Windows

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) with the WSL 2 option. In its settings, turn on
   **Start Docker Desktop when you sign in** so the server comes back after a restart.
2. Copy this folder to the PC and double-click `start-school-server.bat`. The first run needs internet.
3. The browser opens a page to create the super admin account. Do this straight away: until it is done, anyone on the
   school network could.
4. Copy the `.env` file somewhere safe. The database and the saved tunnel token cannot be opened without it.

If other devices cannot open `http://<PC address>:3000`, allow Docker Desktop through Windows Firewall for private networks.

After changing the code, run `start-school-server.bat` again. It rebuilds the portal and applies new database migrations.

`docker compose down` stops the server and keeps the data. **`docker compose down -v` deletes the whole database.**

## Internet gateway

- **Off** is the default. No tunnel is started until the super admin turns access on.
- Turning access off blocks internet visitors at once with a "Local-Only Mode" page. The tunnel itself stays connected
  until the next restart, so visitors see that page and the temporary address survives being turned back on.
- If the portal cannot check the switch, internet visitors are refused.
- The database admin screen, the database and the Supabase gateway listen on the server PC only.
- Live updates over websockets work on the school network only, because the switch cannot
  close a websocket that is already open.

### Using your own domain

1. In the Cloudflare dashboard, create a tunnel and copy its token.
2. Add a public hostname to the tunnel, such as `portal.yourschool.edu.in`, with the service `http://nextjs:3000`.
3. In the portal choose **Your school's own domain**, enter the domain and token, and click **Save & switch mode**.

## How it fits together

| Service | Job |
| --- | --- |
| `nextjs` | The portal on port 3000. `src/middleware.ts` applies the internet switch and checks roles. |
| `/supabase/*` | Sent on to `supabase-kong` by `next.config.ts`, so one address covers Auth and Storage. |
| `tunnel-controller` | Runs `cloudflared` to match `system_settings`, and writes back the address and status. |
| `migrate` | Applies new files in `supabase/migrations` at each start. |

## Checks

```sh
npm install
npm test && npm run typecheck && npm run lint
# Row-level security, as every role, against the running database. Changes nothing.
docker compose exec -T supabase-db psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/rls.sql
```
