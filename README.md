# Century Mall Cinema

A ticket system for one cinema in Addis Ababa. Guests choose seats online, reception takes cash, and the door scans QR codes with a phone. There is also a 3D mall to walk through that sells the same real seats.

**Live site: https://mall-system-wheat.vercel.app**

[Run it](#run-it) · [Example accounts](#example-accounts) · [A visit, step by step](#a-visit-step-by-step) · [How it is built](#how-it-is-built) · [Put it online](#put-it-online) · [Tests](#tests)

![The front page: a cinema hall seen from the back row, where every seat is a real one](docs/home.jpg)

## Run it

You need Docker, nothing else.

```bash
docker compose up -d --build --wait
```

Open http://localhost:8080 and sign in with an account from the table below.

| To | Run |
| --- | --- |
| Stop it and keep the data | `docker compose stop` |
| Start it again | `docker compose up -d --wait` |
| Delete all local data and start with fresh examples | `docker compose down -v`, then the first command again |
| Add the next two weeks of sample showings | `docker compose run --rm api /centurymall programme` |

## Example accounts

The first start fills the empty database. The password is **`century-demo`** for every account.

| Role | Email | Password | What they do |
| --- | --- | --- | --- |
| Manager | `manager@centurymall.test` | `century-demo` | Movies and posters, showtimes, halls, staff, sales, and everything below |
| Reception | `reception@centurymall.test` | `century-demo` | Sells for cash, takes payment for reservations, refunds, prints tickets |
| Door | `door@centurymall.test` | `century-demo` | Picks the showing and scans tickets with the phone camera |
| Customer | `customer@centurymall.test` | `century-demo` | Has a paid booking, with its ticket QR code |
| Customer | `customer2@centurymall.test` | `century-demo` | Has a reservation that still has to be paid at reception |

The sign-in page also has a button for each role.

> [!WARNING]
> These accounts exist only on a copy that you run yourself. They do not work on the live site, and must never be turned on there: everybody can read this page.

The example data also has three halls, nine made-up movies, a week of showings with several hundred sales, and some guests already inside the first showing. It is only added when there are no accounts yet, so a restart never changes your data.

## A visit, step by step

1. **The guest chooses seats.** They are held for 10 minutes while the guest signs in or registers.
2. **The guest reserves.** They get a payment QR code, which is also under My tickets.
3. **Reception scans it.** On the Sell page, press **Scan to take payment**, take the cash, and press **Cash received**. The booking number can be typed too.
4. **The guest's page turns into the ticket** within a few seconds.
5. **The door scans the ticket.** The screen turns green once. A second scan says when the ticket was first used.

![Three phone screens: the guest's payment code, reception taking the payment, and the ticket](docs/pay-at-reception.jpg)

To try this alone, use two browsers, or one normal and one private window: `customer2` in one and `reception` in the other.

| Choosing seats | The manager's overview |
| --- | --- |
| ![Seat plan with standard, VIP and taken seats](docs/seats.jpg) | ![Sales, showings and a chart of the last seven days](docs/manager.jpg) |

## The 3D mall

http://localhost:8080/3d is the same cinema as a place: a taxi ride, the mall, the lift to the fifth floor, reception and the hall. It uses the same accounts, showings, seats and tickets as the ordinary pages. Each hall is built from the seat plan of the chosen showing, so a new hall from the manager appears by itself.

| The entrance | The hall, with a booking open |
| --- | --- |
| ![The mall entrance at dusk](docs/mall-3d.jpg) | ![The 3D hall next to a payment code](docs/hall-3d.jpg) |

## Rules the system keeps

- A seat is sold once per showing, and a hall never has two showings at the same time. The database itself refuses both.
- A guest can book up to 8 seats for one showing. Chosen seats are held for 10 minutes.
- A reservation must be paid 30 minutes before the movie, or the seats are free again.
- Each hall is kept 20 extra minutes after a movie for cleaning.
- A ticket works once, for its own showing. A payment code does not open the hall door.
- When a showing is cancelled, its tickets stop working and reception sees who gets money back.
- Anyone can register as a customer. Only a manager can add staff.
- All times are Addis Ababa time.

## How it is built

| Part | Made with | Where |
| --- | --- | --- |
| Website | React 19, TypeScript, Vite | `frontend/src/pages`, `frontend/src/manage` |
| Front page | SVG and CSS | `frontend/src/landing` |
| 3D mall | three.js, React Three Fiber | `frontend/src/world`, loaded only by visitors who open it |
| API | Go, Gin | `backend/internal/api` |
| Data and rules | PostgreSQL 17, pgx | `backend/internal/store`, tables in `migrations/` |
| Example data | Go | `backend/internal/store/seed.go` and `programme.go` |

The API makes its own tables when it starts. To work on the website with live reload, keep Docker running and start Vite (this needs Node.js):

```bash
cd frontend && npm install && npm run dev
```

### Settings

Docker Compose reads these from a file named `.env` next to `docker-compose.yml`. All of them are optional on your own computer.

| Name | With Docker | Meaning |
| --- | --- | --- |
| `SEED_DATA` | `1` | `1` adds the example accounts and data to an empty database |
| `TEST_PAYMENTS` | `1` | `1` shows a pretend online payment. No money moves |
| `MANAGER_EMAIL`, `MANAGER_PASSWORD` | empty | The first manager, only used while there is none. Password of 10 characters or more |
| `POSTGRES_PASSWORD` | `century-local` | Database password. Choose it before the first start |
| `WEB_PORT`, `WEB_BIND` | `8080`, `127.0.0.1` | Where the site opens |

Without Docker, the API also needs `DATABASE_URL`.

## Put it online

The website and the Go API run in one project on **Vercel**, set up by `vercel.json`. The data is in PostgreSQL 17 on **Neon**. Every push to `main` updates the live site.

1. **Neon.** Use a database that belongs to Century Mall alone. If the Neon project already holds another app, add a second database next to it, named `century_mall`. Copy its connection string; the pooled one is right for Vercel.
2. **Vercel.** Add New, Project, import this repository, and keep the root directory as it is. Before you deploy, add these environment variables, for Production only:
   - `DATABASE_URL`: the string from Neon. Check that the name after the last `/` is `century_mall`.
   - `MANAGER_EMAIL` and `MANAGER_PASSWORD`: your own first manager.
3. **Check.** Sign in as the manager, add a hall, a movie and a showtime, reserve a seat as a guest, take the payment at reception, and scan the ticket with a phone.

If the pages open but nothing loads, read the API's log in Vercel. It says what is missing, for example a manager or the database.

- **Sample movies on a live site:** `docker compose run --rm -e DATABASE_URL='...' api /centurymall programme` adds movies, halls and two weeks of showings, but no accounts and no sales. The movies are made up, so hide them under Movies before real guests come.
- **Leave `SEED_DATA` and `TEST_PAYMENTS` unset**, so there are no example accounts and no pretend payment.
- **Never put the connection string in this repository.**
- Vercel's support for Go, and for several services in one project, is in beta.
- Sign-in attempts are counted by each running copy of the API, so on a busy day the limit is looser than 30 a minute.

### On your own server

Put this in `.env` and start with an empty database:

```
SEED_DATA=0
TEST_PAYMENTS=0
MANAGER_EMAIL=you@example.com
MANAGER_PASSWORD=a long password
POSTGRES_PASSWORD=another long password
```

Phones open the camera only on `https://`, so the site needs a real domain with a certificate. Back up the database every day:

```bash
docker compose exec -T db pg_dump -U century century > backup.sql
```

## What is not there yet

- **Real online payment.** It needs a merchant account (Telebirr, Chapa) and work to connect it. Until then guests reserve and pay at reception.
- **Email and SMS.** Tickets are shown on the site only, and a manager sets new passwords for staff.

## Tests

```bash
docker compose run --rm --build test
```

They use a real PostgreSQL, and include 20 people wanting one seat and 12 phones scanning one ticket at the same moment.
