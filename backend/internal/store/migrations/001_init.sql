-- Lets one constraint compare a hall with "=" and a time range with "overlaps".
CREATE EXTENSION IF NOT EXISTS btree_gist SCHEMA public;

CREATE TABLE users (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email         text NOT NULL UNIQUE CHECK (email = lower(email)),
    name          text NOT NULL,
    phone         text NOT NULL DEFAULT '',
    role          text NOT NULL CHECK (role IN ('customer', 'manager', 'reception', 'door')),
    active        boolean NOT NULL DEFAULT true,
    password_hash text NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now()
);

-- Only a hash of the cookie is stored, so a leaked table cannot sign anyone in.
CREATE TABLE sessions (
    token_hash bytea PRIMARY KEY,
    user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);

CREATE TABLE movies (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title      text NOT NULL,
    synopsis   text NOT NULL,
    genre      text NOT NULL,
    minutes    integer NOT NULL CHECK (minutes BETWEEN 1 AND 600),
    age        text NOT NULL,
    language   text NOT NULL,
    art        text NOT NULL,                       -- a drawn poster, used until one is uploaded
    active     boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Kept apart so that lists of movies never load pictures.
CREATE TABLE posters (
    movie_id   bigint PRIMARY KEY REFERENCES movies ON DELETE CASCADE,
    kind       text NOT NULL,
    image      bytea NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE halls (
    id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL UNIQUE
);

CREATE TABLE seats (
    id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    hall_id   bigint NOT NULL REFERENCES halls ON DELETE CASCADE,
    row_label text NOT NULL,
    number    integer NOT NULL,
    x         integer NOT NULL,                     -- column on the plan; aisles leave a gap
    y         integer NOT NULL,
    vip       boolean NOT NULL,
    UNIQUE (hall_id, row_label, number),
    UNIQUE (hall_id, id)
);

CREATE TABLE showtimes (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    movie_id        bigint NOT NULL REFERENCES movies,
    hall_id         bigint NOT NULL REFERENCES halls,
    starts_at       timestamptz NOT NULL,
    ends_at         timestamptz NOT NULL,           -- includes the time to clean the hall
    price_cents     bigint NOT NULL CHECK (price_cents >= 0),
    vip_price_cents bigint NOT NULL CHECK (vip_price_cents >= 0),
    status          text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'cancelled')),
    CHECK (ends_at > starts_at),
    UNIQUE (id, hall_id),
    -- A hall can never show two movies at once.
    CONSTRAINT one_movie_per_hall EXCLUDE USING gist
        (hall_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (status = 'scheduled')
);
CREATE INDEX showtimes_start ON showtimes (starts_at);
CREATE INDEX showtimes_movie ON showtimes (movie_id, starts_at);

-- held       seats kept for ten minutes while a customer pays
-- reserved   seats kept until shortly before the movie, to be paid at reception
-- refund_due paid, then the showing was cancelled: reception owes the money
CREATE TABLE orders (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ref         text NOT NULL UNIQUE,
    showtime_id bigint NOT NULL REFERENCES showtimes,
    customer_id bigint REFERENCES users,            -- empty for people who buy at reception
    name        text NOT NULL,
    phone       text NOT NULL,
    status      text NOT NULL CHECK (status IN ('held', 'reserved', 'paid', 'expired', 'cancelled', 'refund_due', 'refunded')),
    method      text NOT NULL DEFAULT '' CHECK (method IN ('', 'cash', 'online_test')),
    total_cents bigint NOT NULL,
    expires_at  timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now(),
    paid_at     timestamptz,
    taken_by    bigint REFERENCES users,            -- who took the money at reception
    refunded_at timestamptz,
    refunded_by bigint REFERENCES users,
    CHECK ((status IN ('held', 'reserved')) = (expires_at IS NOT NULL)),
    CHECK (status NOT IN ('paid', 'refund_due', 'refunded') OR paid_at IS NOT NULL)
);
CREATE INDEX orders_showtime ON orders (showtime_id);
CREATE INDEX orders_customer ON orders (customer_id, created_at DESC);
CREATE INDEX orders_paid ON orders (paid_at);

CREATE TABLE tickets (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id      bigint NOT NULL REFERENCES orders,
    showtime_id   bigint NOT NULL,
    hall_id       bigint NOT NULL,
    seat_id       bigint NOT NULL,
    price_cents   bigint NOT NULL,
    code          text NOT NULL UNIQUE,
    active        boolean NOT NULL DEFAULT true,    -- false once the seat is free again
    checked_in_at timestamptz,
    checked_in_by bigint REFERENCES users,
    CHECK ((checked_in_at IS NULL) = (checked_in_by IS NULL)),
    CHECK (active OR checked_in_at IS NULL),
    -- The seat must be in the hall of the showing.
    FOREIGN KEY (showtime_id, hall_id) REFERENCES showtimes (id, hall_id),
    FOREIGN KEY (hall_id, seat_id) REFERENCES seats (hall_id, id)
);
-- The rule everything rests on: one seat, one showing, one ticket.
CREATE UNIQUE INDEX one_ticket_per_seat ON tickets (showtime_id, seat_id) WHERE active;
CREATE INDEX tickets_order ON tickets (order_id);

-- Every attempt at a door, allowed or refused.
CREATE TABLE scans (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    showtime_id bigint NOT NULL REFERENCES showtimes,
    staff_id    bigint NOT NULL REFERENCES users,
    code        text NOT NULL,
    result      text NOT NULL,
    seat        text NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scans_showtime ON scans (showtime_id, id DESC);
