import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { movieDetailRequest, type MovieDetail } from '../lib/api'
import type { MovieResult } from '../lib/movie'
import { movieKey, readWatchLater, writeWatchLater, type SavedMovie } from '../lib/watchLater'
import { useAuth } from './AuthContext'

type WatchLaterContextValue = {
  items: SavedMovie[]
  count: number
  isSaved: (movie: MovieResult) => boolean
  toggle: (movie: MovieResult) => boolean
  remove: (movie: MovieResult) => void
}

const WatchLaterContext = createContext<WatchLaterContextValue | null>(null)

export function WatchLaterProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const username = user?.username ?? ''
  const [items, setItems] = useState<SavedMovie[]>([])

  useEffect(() => {
    if (!username) {
      setItems([])
      return
    }
    setItems(readWatchLater(username))
  }, [username])

  useEffect(() => {
    if (username) {
      writeWatchLater(username, items)
    }
  }, [items, username])

  useEffect(() => {
    if (!username) return
    const missingNewPosters = items.filter((item) => !item.new_poster_url && item.title)
    if (missingNewPosters.length === 0) return

    let cancelled = false

    void (async () => {
      const updates = await Promise.all(
        missingNewPosters.map(async (item) => {
          try {
            const { ok, data } = await movieDetailRequest(item.title)
            if (!ok) return null
            const details = data as MovieDetail
            return {
              key: movieKey(item),
              new_poster_url: details.new_poster_url || details.poster_url,
            }
          } catch {
            return null
          }
        }),
      )

      if (cancelled) return

      const posterByKey = new Map(
        updates
          .filter((update): update is { key: string; new_poster_url: string } => Boolean(update?.new_poster_url))
          .map((update) => [update.key, update.new_poster_url]),
      )

      if (posterByKey.size === 0) return

      setItems((current) =>
        current.map((item) => {
          const newPosterUrl = posterByKey.get(movieKey(item))
          return newPosterUrl ? { ...item, new_poster_url: newPosterUrl } : item
        }),
      )
    })()

    return () => {
      cancelled = true
    }
  }, [items, username])

  const savedKeys = useMemo(() => new Set(items.map(movieKey)), [items])

  const isSaved = useCallback((movie: MovieResult) => savedKeys.has(movieKey(movie)), [savedKeys])

  const toggle = useCallback(
    (movie: MovieResult) => {
      if (!username) return false
      const key = movieKey(movie)
      let added = false
      setItems((current) => {
        if (current.some((item) => movieKey(item) === key)) {
          return current.filter((item) => movieKey(item) !== key)
        }
        added = true
        return [{ ...movie, savedAt: Date.now() }, ...current]
      })
      return added
    },
    [username],
  )

  const remove = useCallback((movie: MovieResult) => {
    const key = movieKey(movie)
    setItems((current) => current.filter((item) => movieKey(item) !== key))
  }, [])

  const value = useMemo(
    () => ({
      items,
      count: items.length,
      isSaved,
      toggle,
      remove,
    }),
    [items, isSaved, toggle, remove],
  )

  return <WatchLaterContext.Provider value={value}>{children}</WatchLaterContext.Provider>
}

export function useWatchLater() {
  const context = useContext(WatchLaterContext)
  if (!context) {
    throw new Error('useWatchLater must be used within WatchLaterProvider')
  }
  return context
}
