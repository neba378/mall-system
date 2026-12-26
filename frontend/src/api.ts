import { QueryCache, QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

export type Role = 'customer' | 'manager' | 'reception' | 'door'
export type Art = 'stadium' | 'desert' | 'neon' | 'reel' | 'lantern' | 'noir' | 'coffee' | 'highland' | 'orbit'

export interface User { id: number; name: string; email: string; phone: string; role: Role; active: boolean }
export interface MovieInput {
  title: string; synopsis: string; genre: string; minutes: number; age: string; language: string; art: Art; active: boolean
}
export interface Movie extends MovieInput { id: number; poster: number; showtimes: Show[] }
export interface Show {
  id: number; movie_id: number; title: string; minutes: number; age: string; language: string; art: Art; poster: number
  hall_id: number; hall: string; starts_at: string; ends_at: string; price_cents: number; vip_price_cents: number
  status: 'scheduled' | 'cancelled'; seats: number; taken: number; checked_in: number
}
export interface Seat { id: number; row: string; number: number; x: number; y: number; vip: boolean }
export type SeatState = 'free' | 'taken' | 'mine' | 'reserved' | 'sold' | 'in'
export interface SeatNow extends Seat { state: SeatState; guest?: string }
export interface Hall { id: number; name: string; seats: Seat[] }
export interface Ticket { id: number; code?: string; row: string; number: number; vip: boolean; price_cents: number; checked_in_at: string | null }
export type OrderStatus = 'held' | 'reserved' | 'paid' | 'expired' | 'cancelled' | 'refund_due' | 'refunded'
export interface Order {
  id: number; ref: string; status: OrderStatus; method: '' | 'cash' | 'online_test'; name: string; phone: string; total_cents: number
  expires_at: string | null; created_at: string; paid_at: string | null; show: Show; tickets: Ticket[]
}
export type ScanResult = 'admitted' | 'already_used' | 'wrong_show' | 'not_paid' | 'not_valid' | 'not_found'
export interface Scan { id: number; code: string; result: ScanResult; seat: string; created_at: string }
export interface Entry {
  admitted: boolean; result: ScanResult; code: string; guest?: string; seat?: string; seat_id?: number; vip: boolean; used_at?: string
  other?: { title: string; hall: string; starts_at: string }
}
export interface Plan { show: Show; seats: SeatNow[] }

export class ApiError extends Error {
  constructor(public status: number, public code: string, detail: string, public fields: Record<string, string> = {}) {
    super(detail)
  }
}

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let response: Response
  const picture = body instanceof Blob
  try {
    response = await fetch('/api' + path, {
      method,
      headers: body === undefined || picture ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : picture ? body : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'offline', 'We cannot reach the cinema. Check your connection and try again.')
  }
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => null)
  if (response.ok && data !== null) return data as T
  throw new ApiError(response.status, data?.code ?? 'error', data?.detail ?? 'Something went wrong. Please try again.', data?.fields)
}

export const queryClient: QueryClient = new QueryClient({
  // Signed out elsewhere, or the session ended: ask the server again, which leads to the sign-in page.
  queryCache: new QueryCache({
    onError: (error) => { if (error instanceof ApiError && error.status === 401) queryClient.invalidateQueries({ queryKey: ['session'] }) },
  }),
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
})

// ---------- Session ----------

interface Session { user: User | null; examples: boolean; test_payments: boolean }

export function useSession() {
  const { data, isPending } = useQuery({ queryKey: ['session'], queryFn: () => api<Session>('/session'), staleTime: 60_000 })
  return { user: data?.user ?? null, examples: data?.examples ?? false, testPayments: data?.test_payments ?? false, isPending }
}

export function useSignIn(mode: 'login' | 'register') {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (form: Record<string, string>) => api<User>('/auth/' + mode, 'POST', form),
    onSuccess: (user) => switchUser(client, user),
  })
}

export async function signOut() {
  await api('/auth/logout', 'POST')
  location.replace('/') // a fresh page, so nothing of this person's stays in memory
}

/** Nothing one person loaded may be shown to the next person on this device. */
async function switchUser(client: QueryClient, user: User) {
  // An answer about the previous person, still on its way, must not overwrite this one.
  await client.cancelQueries({ queryKey: ['session'] })
  client.setQueryData<Session>(['session'], (old) => ({ examples: false, test_payments: false, ...old, user }))
  client.removeQueries({ predicate: (q) => !['session', 'movies', 'show'].includes(String(q.queryKey[0])) })
  client.invalidateQueries({ queryKey: ['show'] })
}

// ---------- Data ----------

export const useMovies = () => useQuery({ queryKey: ['movies'], queryFn: () => api<Movie[]>('/movies'), refetchInterval: 30_000 })
export const useShow = (id: number | null) => useQuery({ queryKey: ['show', id], queryFn: () => api<Plan>('/showtimes/' + id), refetchInterval: 4000, enabled: id !== null })
export const useOrder = (id: number) => useQuery({ queryKey: ['orders', id], queryFn: () => api<Order>('/orders/' + id),
  refetchInterval: (q) => q.state.data?.status === 'reserved' ? 3000 : 8000 }) // at the counter the ticket has to appear quickly
export const useOrders = (enabled = true) => useQuery({ enabled, queryKey: ['orders'], queryFn: () => api<Order[]>('/orders'), refetchInterval: 15_000 })
