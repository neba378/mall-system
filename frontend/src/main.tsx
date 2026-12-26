import '@fontsource/alata'
import '@fontsource/noto-sans-ethiopic/ethiopic-400.css'
import './styles.css'
import './landing.css'
import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode, useEffect, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { queryClient, signOut, useSession, type Role } from './api'
import { homeFor } from './format'
import { Halls } from './manage/Halls'
import { Movies } from './manage/Movies'
import { Overview } from './manage/Overview'
import { ManageShow, Schedule } from './manage/Schedule'
import { Staff } from './manage/Staff'
import { Account, SignIn } from './pages/Account'
import { City } from './pages/City'
import { ChooseSeats, MyTickets, OrderPage } from './pages/Booking'
import { DeskBookings, DeskShow, PayFirst } from './pages/Desk'
import { DoorShow } from './pages/Door'
import { Home, MoviePage } from './pages/Home'
import { ShowList } from './pages/ShowList'
import { Button, Loading, Logo, toast, Toasts } from './ui'

const links: Record<Role | 'guest', [string, string, boolean?][]> = {
  guest: [['/', 'What is on', true]],
  customer: [['/', 'What is on', true], ['/tickets', 'My tickets']],
  reception: [['/desk', 'Sell', true], ['/desk/bookings', 'Bookings']],
  door: [['/door', 'Scan tickets']],
  manager: [['/manage', 'Overview', true], ['/manage/schedule', 'Schedule'], ['/manage/movies', 'Movies'], ['/manage/halls', 'Halls'], ['/manage/staff', 'Staff'], ['/desk', 'Sell', true], ['/desk/bookings', 'Bookings'], ['/door', 'Door']],
}

function Layout() {
  const { user } = useSession()
  const { pathname } = useLocation()
  useEffect(() => { scrollTo(0, 0) }, [pathname])
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="top">
        <Link to={user ? homeFor[user.role] : '/'} aria-label="Century Mall, home"><Logo /></Link>
        <nav aria-label="Main">{links[user?.role ?? 'guest'].map(([to, label, end]) => <NavLink key={to} to={to} end={end}>{label}</NavLink>)}{(!user || user.role === 'customer') && <Link to="/3d">3D city</Link>}</nav>
        {user
          ? <div className="account"><Link to="/account" aria-label="My account">{user.name.split(' ')[0]}</Link><Button kind="quiet" onClick={() => { signOut().catch(toast) }}>Sign out</Button></div>
          : <Link className="button quiet" to="/sign-in">Sign in</Link>}
      </header>
      <Outlet />
      <footer><Logo /><span>Addis Ababa. All times are Addis Ababa time.</span></footer>
    </>
  )
}

const Page = () => <main id="main"><Outlet /></main>
const MovieRoute = () => <MoviePage id={Number(useParams().id)} />

/** Only tidies the screen. The API checks every request for itself. */
function For({ roles }: { roles: Role[] }): ReactNode {
  const { user, isPending } = useSession()
  const { pathname } = useLocation()
  if (isPending) return <Loading />
  if (!user) return <Navigate to="/sign-in" replace state={{ from: pathname }} />
  if (!roles.includes(user.role)) return <div className="state"><h1>This page is not for your account</h1><p>You are signed in as {user.name}.</p><Link className="button" to={homeFor[user.role]}>Go to your page</Link></div>
  return <Outlet />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="3d" element={<City />} />
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="movies/:id" element={<MovieRoute />} />
            <Route element={<Page />}>
              <Route path="showtimes/:id" element={<ChooseSeats />} />
              <Route path="sign-in" element={<SignIn />} />
              <Route element={<For roles={['customer']} />}>
                <Route path="orders/:id" element={<OrderPage />} />
                <Route path="tickets" element={<MyTickets />} />
              </Route>
              <Route element={<For roles={['customer', 'reception', 'door', 'manager']} />}><Route path="account" element={<Account />} /></Route>
              <Route element={<For roles={['reception', 'manager']} />}>
                <Route path="desk" element={<div className="stack wide-gap"><PayFirst /><ShowList place="desk" title="Sell seats" /></div>} />
                <Route path="desk/bookings" element={<DeskBookings />} />
                <Route path="desk/:id" element={<DeskShow />} />
              </Route>
              <Route element={<For roles={['door', 'manager']} />}>
                <Route path="door" element={<ShowList place="door" title="Which door are you at?" />} />
                <Route path="door/:id" element={<DoorShow />} />
              </Route>
              <Route path="manage" element={<For roles={['manager']} />}>
                <Route index element={<Overview />} />
                <Route path="schedule" element={<Schedule />} />
                <Route path="showtimes/:id" element={<ManageShow />} />
                <Route path="movies" element={<Movies />} />
                <Route path="halls" element={<Halls />} />
                <Route path="staff" element={<Staff />} />
              </Route>
              <Route path="*" element={<div className="state"><h1>This page does not exist</h1><Link className="button" to="/">See what is on</Link></div>} />
            </Route>
          </Route>
        </Routes>
        <Toasts />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
