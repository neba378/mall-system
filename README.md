# Century Mall Cinema

A ticket system for one cinema: guests book seats online, reception sells for cash, and the door scans the QR codes with a phone.

## Run it

```bash
docker compose up -d --build --wait
```

Open http://localhost:8080. The first start creates the database with three halls, nine example movies, a week of showings and one account for each role.

## The front page

The front page is the hall, seen from the back row. The seats in it are the real ones of the next showing, and a click on one opens the booking with that seat chosen. Further down, scrolling takes the lift up through the five floors. The code is in `frontend/src/landing`.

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
- A reservation has a payment QR code under My tickets. Reception presses “Scan to take payment” on the Sell or Bookings page, takes the cash, and the guest's page turns into the ticket within a few seconds. The payment code does not open the hall door.
- When a showing is cancelled, its tickets stop working and reception sees who gets money back.
- All times are Addis Ababa time.

## Put it online

The website and the Go API run in one project on **Vercel**, set up by `vercel.json`. The data is in PostgreSQL 17 on **Neon**.

1. **Neon.** Use a database that belongs to Century Mall alone. The app makes its own tables and must not share them with another app. If the Neon project already holds one, add a second database next to it, named `century_mall`. Copy its connection string; the pooled one is right for Vercel.
2. **Vercel.** Add New, Project, import this repository, and keep the root directory as it is. Before you deploy, add these environment variables, for Production only:
   - `DATABASE_URL`: the string from Neon. Check that the name after the last `/` is `century_mall`.
   - `MANAGER_EMAIL` and `MANAGER_PASSWORD`: the first manager, password of 10 characters or more. They are only used while there is no manager.
3. **Check.** Sign in as the manager, add a hall, a movie and a showtime, reserve a seat as a guest, take the payment at reception, and scan the ticket with a phone.

If the pages open but nothing loads, read the API's log in Vercel. It says what is missing, for example a manager or the database.

- To show the site with something on it, `docker compose run --rm -e DATABASE_URL='...' api /centurymall programme` adds the sample movies, three halls and two weeks of showings, but no accounts and no sales. Run it again later to add the next days. The movies are made up, so hide them under Movies before real guests come.
- Never put the connection string in this repository.
- Vercel's support for Go, and for several services in one project, is in beta.
- The example accounts and the pretend online payment stay off, because `SEED_DATA` and `TEST_PAYMENTS` are not set. Everybody can read the example passwords, so never turn them on for a real site.
- Sign-in attempts are counted by each running copy of the API, so on a busy day the limit is looser than 30 a minute.

## Before real use

On Vercel this is already done by the steps above. To run a real cinema with Docker on your own server, put this in a file named `.env` next to `docker-compose.yml`, and start with an empty database:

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
- Back up the database every day. With Docker: `docker compose exec -T db pg_dump -U century century > backup.sql`

## Tests

```bash
docker compose run --rm --build test
```

They use a real PostgreSQL and include 20 people wanting one seat and 12 phones scanning one ticket at the same moment.
