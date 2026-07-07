import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { WatchLaterProvider } from './context/WatchLaterContext'
import { Layout } from './components/Layout'
import { RequireAuth } from './components/RequireAuth'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { SearchResultsPage } from './pages/SearchResultsPage'
import { WatchLaterPage } from './pages/WatchLaterPage'
import { MovieDetailPage } from './pages/MovieDetailPage'
import { MoviesShowsPage } from './pages/MoviesShowsPage'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <WatchLaterProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<HomePage />} />
            <Route
              path="/results"
              element={
                <RequireAuth>
                  <SearchResultsPage />
                </RequireAuth>
              }
            />
            <Route
              path="/movies"
              element={
                <RequireAuth>
                  <MoviesShowsPage />
                </RequireAuth>
              }
            />
            <Route
              path="/watch-later"
              element={
                <RequireAuth>
                  <WatchLaterPage />
                </RequireAuth>
              }
            />
            <Route path="/movie" element={<MovieDetailPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
        </WatchLaterProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
