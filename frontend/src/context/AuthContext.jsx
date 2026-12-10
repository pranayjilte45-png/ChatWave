import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import apiClient from '../api/client';
import { disconnectSocket } from '../socket/socket';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('chatwave_token'));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('chatwave_token')));

  const logout = useCallback(() => {
    localStorage.removeItem('chatwave_token');
    disconnectSocket();
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      disconnectSocket();
      setToken(null);
      setUser(null);
    };
    window.addEventListener('chatwave:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('chatwave:unauthorized', handleUnauthorized);
  }, []);

  useEffect(() => {
    let active = true;
    async function verifySession() {
      if (!token) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const res = await apiClient.get('/auth/me');
        if (active) {
          setUser(res.data.user);
        }
      } catch {
        if (active) {
          localStorage.removeItem('chatwave_token');
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    verifySession();
    return () => {
      active = false;
    };
  }, [token]);

  const login = async (email, password) => {
    const res = await apiClient.post('/auth/login', { email, password });
    const { token: newToken, user: loggedInUser } = res.data;
    localStorage.setItem('chatwave_token', newToken);
    setToken(newToken);
    setUser(loggedInUser);
    return loggedInUser;
  };

  const register = async ({ name, email, password, about }) => {
    const res = await apiClient.post('/auth/register', { name, email, password, about });
    const { token: newToken, user: registeredUser } = res.data;
    localStorage.setItem('chatwave_token', newToken);
    setToken(newToken);
    setUser(registeredUser);
    return registeredUser;
  };

  const updateProfile = async (payload) => {
    const res = await apiClient.put('/users/profile', payload);
    setUser(res.data.user);
    return res.data.user;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(user && token),
        login,
        register,
        logout,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
