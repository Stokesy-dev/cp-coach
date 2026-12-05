import { BrowserRouter, Routes, Route, Outlet } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import Login from './pages/Login';
import LinkHandle from './pages/LinkHandle';
import Dashboard from './pages/Dashboard';
import Settings from './pages/Settings';
import Demo from './pages/Demo';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/demo" element={<Demo />} />
        <Route element={<AuthProvider><Outlet /></AuthProvider>}>
          <Route path="/" element={<Login />} />
          <Route path="/link-handle" element={
            <ProtectedRoute requireHandle={false}>
              <LinkHandle />
            </ProtectedRoute>
          } />
          <Route path="/dashboard" element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          } />
          <Route path="/settings" element={
            <ProtectedRoute>
              <Settings />
            </ProtectedRoute>
          } />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
