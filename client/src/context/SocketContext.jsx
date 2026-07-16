import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);
const SOCKET_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export const SocketProvider = ({ children }) => {
  const { user, currentCircle } = useAuth();
  const [socket, setSocket] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]); // List of online user IDs in the active circle
  const [alerts, setAlerts] = useState([]); // Real-time alerts collected during session
  const prevCircleIdRef = useRef(null);

  useEffect(() => {
    // Connect socket only if user is logged in
    if (!user) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
      }
      setOnlineUsers([]);
      setAlerts([]);
      prevCircleIdRef.current = null;
      return;
    }

    const token = localStorage.getItem('accessToken');
    const newSocket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling']
    });

    newSocket.on('connect', () => {
      console.log('Socket.io connected with ID:', newSocket.id);
      
      // If we have an active circle, join its room immediately
      if (currentCircle?._id) {
        newSocket.emit('join-circle', { careCircleId: currentCircle._id });
        prevCircleIdRef.current = currentCircle._id;
      }
    });

    // Listen to caregiver presence updates
    newSocket.on('presence:update', (onlineIds) => {
      setOnlineUsers(onlineIds);
    });

    // Listen to real-time missed medication alarms
    newSocket.on('alert:missedMedication', (alertData) => {
      console.log('Missed medication alert received:', alertData);
      setAlerts(prev => [alertData, ...prev]);
      
      // Play a subtle notification chime if supported
      try {
        const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-600.wav');
        audio.volume = 0.5;
        audio.play();
      } catch (err) {
        console.warn('Audio chime failed to play: user interaction required.', err);
      }
    });

    newSocket.on('connect_error', (err) => {
      console.error('Socket connection error:', err.message);
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [user]);

  // Handle joining and leaving rooms dynamically when caregiver switches active Care Circles
  useEffect(() => {
    if (!socket || !user) return;

    const currentCircleId = currentCircle?._id;
    const prevCircleId = prevCircleIdRef.current;

    if (currentCircleId !== prevCircleId) {
      if (prevCircleId) {
        socket.emit('leave-circle', { careCircleId: prevCircleId });
      }
      if (currentCircleId) {
        socket.emit('join-circle', { careCircleId: currentCircleId });
        prevCircleIdRef.current = currentCircleId;
      } else {
        setOnlineUsers([]);
        prevCircleIdRef.current = null;
      }
    }
  }, [currentCircle, socket, user]);

  const clearAlerts = () => setAlerts([]);

  const value = {
    socket,
    onlineUsers,
    alerts,
    clearAlerts
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};
