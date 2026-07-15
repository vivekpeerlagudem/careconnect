import React, { createContext, useState, useEffect, useContext } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [circles, setCircles] = useState([]);
  const [currentCircle, setCurrentCircle] = useState(null);
  const [loading, setLoading] = useState(true);

  // Initialize Auth state from LocalStorage on mount
  useEffect(() => {
    const initializeAuth = async () => {
      const storedUser = localStorage.getItem('user');
      const token = localStorage.getItem('accessToken');

      if (storedUser && token) {
        try {
          setUser(JSON.parse(storedUser));
          // Load circles for the logged-in user
          await fetchCircles();
        } catch (err) {
          console.error('Failed to parse stored user or fetch initial circles', err);
          logout();
        }
      }
      setLoading(false);
    };

    initializeAuth();

    // Listen to token-expiry events from our API interceptor
    const handleLogoutEvent = () => {
      logout(false); // logout without redirect event loop
    };
    window.addEventListener('auth-logout', handleLogoutEvent);
    
    return () => {
      window.removeEventListener('auth-logout', handleLogoutEvent);
    };
  }, []);

  const fetchCircles = async () => {
    try {
      const res = await api.get('/circles');
      if (res.data.success) {
        setCircles(res.data.circles);
        
        // Auto-select first circle if none is set
        const savedCircleId = localStorage.getItem('selectedCircleId');
        if (res.data.circles.length > 0) {
          const matchedCircle = res.data.circles.find(c => c._id === savedCircleId);
          if (matchedCircle) {
            setCurrentCircle(matchedCircle);
          } else {
            setCurrentCircle(res.data.circles[0]);
            localStorage.setItem('selectedCircleId', res.data.circles[0]._id);
          }
        } else {
          setCurrentCircle(null);
          localStorage.removeItem('selectedCircleId');
        }
      }
    } catch (error) {
      console.error('Failed to fetch circles:', error);
    }
  };

  const login = async (email, password) => {
    setLoading(true);
    try {
      const res = await api.post('/auth/login', { email, password });
      if (res.data.success) {
        const { accessToken, refreshToken, user: userData } = res.data;
        
        localStorage.setItem('accessToken', accessToken);
        localStorage.setItem('refreshToken', refreshToken);
        localStorage.setItem('user', JSON.stringify(userData));
        
        setUser(userData);
        
        // Fetch circles right after login
        const circlesRes = await api.get('/circles');
        if (circlesRes.data.success) {
          const userCircles = circlesRes.data.circles;
          setCircles(userCircles);
          if (userCircles.length > 0) {
            setCurrentCircle(userCircles[0]);
            localStorage.setItem('selectedCircleId', userCircles[0]._id);
          }
        }
        return { success: true };
      }
    } catch (error) {
      let errorMsg = 'Invalid credentials';
      if (error.response?.data) {
        if (error.response.data.error) {
          errorMsg = error.response.data.error;
        } else if (error.response.data.errors && Array.isArray(error.response.data.errors)) {
          errorMsg = error.response.data.errors.map(e => e.message).join(', ');
        }
      } else if (error.message) {
        errorMsg = `Connection error: ${error.message}`;
      }
      return {
        success: false,
        error: errorMsg
      };
    } finally {
      setLoading(false);
    }
  };

  const register = async (name, email, password) => {
    setLoading(true);
    try {
      const res = await api.post('/auth/register', { name, email, password });
      if (res.data.success) {
        const { accessToken, refreshToken, user: userData } = res.data;
        
        localStorage.setItem('accessToken', accessToken);
        localStorage.setItem('refreshToken', refreshToken);
        localStorage.setItem('user', JSON.stringify(userData));
        
        setUser(userData);
        setCircles([]);
        setCurrentCircle(null);
        return { success: true };
      }
    } catch (error) {
      let errorMsg = 'Registration failed';
      if (error.response?.data) {
        if (error.response.data.error) {
          errorMsg = error.response.data.error;
        } else if (error.response.data.errors && Array.isArray(error.response.data.errors)) {
          errorMsg = error.response.data.errors.map(e => e.message).join(', ');
        }
      } else if (error.message) {
        errorMsg = `Connection error: ${error.message}`;
      }
      return {
        success: false,
        error: errorMsg
      };
    } finally {
      setLoading(false);
    }
  };

  const logout = async (callApi = true) => {
    if (callApi) {
      try {
        await api.post('/auth/logout');
      } catch (err) {
        console.error('Logout error on backend:', err);
      }
    }
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    localStorage.removeItem('selectedCircleId');
    setUser(null);
    setCircles([]);
    setCurrentCircle(null);
  };

  const selectCircle = (circleId) => {
    const circle = circles.find(c => c._id === circleId);
    if (circle) {
      setCurrentCircle(circle);
      localStorage.setItem('selectedCircleId', circleId);
    }
  };

  const value = {
    user,
    circles,
    currentCircle,
    loading,
    login,
    register,
    logout,
    fetchCircles,
    selectCircle
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
