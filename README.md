# Century Mall Cinema

A ticket system for one cinema: guests book seats online, reception sells for cash, and the door scans the QR codes with a phone.

## Run it

```bash
docker compose up -d --build --wait
```

Open http://localhost:8080. The first start creates the database with three halls, six example movies, a week of showings and one account for each role.

## The 3D cinema

http://localhost:8080/3d is the same cinema as a place to walk through: a taxi ride, the mall, the lift, reception and the hall. It uses the same accounts, movies, seats and tickets as the ordinary pages. The hall is built from the seat plan of the chosen showing, so a new hall or showing from the manager appears by itself. The code is in `frontend/src/world`, and it is only loaded by visitors who open this page.

## Roles

| Role | What they do | Example account |
| --- | --- | --- |
| Customer | Registers, books up to 8 seats, pays online or reserves and pays at reception, shows the QR code | `customer@centurymall.test` |
| Reception | Sells for cash, takes payment for reservations, refunds, prints tickets | `reception@centurymall.test` |
| Door | Picks the showing, scans tickets with the phone camera | `door@centurymall.test` |
| Manager | Movies and posters, showtimes, halls, staff, sales, and everything above | `manager@centurymall.test` |

The sign-in page has a button for each example account. Their password is in `backend/internal/store/seed.go`.
Anyone can register as a customer. Only a manager can add staff.

## Rules the system keeps

- A seat is sold once per showing, and a hall never has two showings at the same time. The database itself refuses both.
- Chosen seats are held for 10 minutes. A reservation must be paid at reception 30 minutes before the movie, or the seats are free again.
- Each hall is kept 20 extra minutes after a movie for cleaning.
- A ticket works once, for its own showing. The second scan says when it was first used.
- When a showing is cancelled, its tickets stop working and reception sees who gets money back.
- All times are Addis Ababa time.

## Put it online

The website goes on **Netlify**. The Go API and the database cannot run there, so they go next to it:

| Part | Where | Set up by |
| --- | --- | --- |
| Website (`frontend/`) | Netlify | `netlify.toml` |
| API (`backend/`) | Render, or any host that runs a Dockerfile | `render.yaml` |
| Database | Neon, or any PostgreSQL 17 | its connection address |

Visitors only see the Netlify address. Netlify passes `/api/*` on to the API and signs each request; the API refuses requests without that signature.

1. **GitHub.** Put this folder in a repository. Netlify and Render both read from it. `.env` is left out on purpose.
2. **Neon.** Create a PostgreSQL 17 database near Frankfurt. Copy the **direct** connection string, not the pooled one. The API creates the tables itself.
3. **Render.** New, Blueprint, choose the repository. Render reads `render.yaml` and asks for:
   - `DATABASE_URL`: the string from Neon
   - `SITE_URL`: your Netlify address, such as `https://century-mall.netlify.app`. Correct it after step 5 if Netlify gives you another name.
   - `MANAGER_EMAIL` and `MANAGER_PASSWORD`: the first manager, password of 10 characters or more
4. **The API address.** Open `https://YOUR-API.onrender.com/api/health`. If the address is not `century-mall-api.onrender.com`, change it in `netlify.toml` and push.
5. **Netlify.** Add new project, import the same repository. The build settings come from `netlify.toml`. Before you deploy, add the environment variable `PROXY_SECRET` with the value Render made (Render, your service, Environment). If you add it later, deploy again.
6. **Check.** Sign in as the manager, add a hall, a movie and a showtime, reserve a seat as a guest, take the payment at reception, and scan the ticket with a phone.

If the pages open but nothing loads, the API is asleep or its address in `netlify.toml` is wrong. If it says "Please use the website", `PROXY_SECRET` differs between Netlify and Render. If only signing in and booking fail, `SITE_URL` is not exactly the address in the browser.

- Render's free plan sleeps after 15 quiet minutes and needs about a minute to wake. Use a paid plan for a real cinema.
- To show it to someone with the example movies, set `SEED_DATA=1` and `TEST_PAYMENTS=1` on Render **before the first start**. Everybody can read the example passwords, so never do this on the real site.
- Why not everything on Netlify: it only runs Go in an old mode that it stops accepting on [July 1, 2027](https://docs.netlify.com/build/functions/lambda-compatibility/).

## Before real use

Put this in a file named `.env` next to `docker-compose.yml`, and start with an empty database:

```
SEED_DATA=0
TEST_PAYMENTS=0
MANAGER_EMAIL=you@example.com
MANAGER_PASSWORD=a long password
POSTGRES_PASSWORD=another long password
```

- `SEED_DATA=0` leaves out the example accounts. They must not exist on a real site.
- Online payment is a **test**: no money moves. Real online payment needs a merchant account (Telebirr, Chapa) and work to connect it. With `TEST_PAYMENTS=0`, guests reserve and pay at reception.
- The camera needs `https://`. It works through ngrok or a real domain, not on `http://` with an IP address.
- There is no email or SMS yet, so a manager sets new passwords for staff, and tickets are only shown on the site.
- Back up the database every day: `docker compose exec -T db pg_dump -U century century > backup.sql`

## Tests

```bash
docker compose run --rm --build test
```

They use a real PostgreSQL and include 20 people wanting one seat and 12 phones scanning one ticket at the same moment.
