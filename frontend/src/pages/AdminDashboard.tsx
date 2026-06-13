import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminAPI } from '../api/client';
import { io, Socket } from 'socket.io-client';
import { Activity, Users, Video, XCircle, ExternalLink } from 'lucide-react';
import { logout } from '../lib/auth';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';

interface Session {
  id: string;
  roomName: string;
  issueDesc: string | null;
  status: string;
  createdAt: string;
  endedAt: string | null;
  recordingStatus: string | null;
  participants: Array<{
    id: string;
    role: string;
    name: string;
  }>;
  _count?: {
    messages: number;
    events: number;
  };
  liveParticipantCount?: number;
}

interface Stats {
  activeSessions: number;
  totalParticipants: number;
  liveKitRooms: number;
}

export const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [filter, setFilter] = useState<'all' | 'active' | 'ended'>('active');
  const [confirmEndSession, setConfirmEndSession] = useState<string | null>(null);

  // Initialize Socket.IO connection
  useEffect(() => {
    const newSocket = io(BACKEND_URL);

    newSocket.on('connect', () => {
      console.log('Connected to admin socket');
      // Request initial session list on connect
      fetchSessions();
    });

    newSocket.on('sessions:list', (data: Session[]) => {
      console.log('Received sessions update:', data.length, 'sessions');
      setSessions(data);
      // Also update stats when sessions change
      adminAPI.getStats().then(setStats).catch(err => console.error('Failed to update stats:', err));
    });

    // BUG 14 FIX: Listen for individual session updates
    newSocket.on('session:updated', (updatedSession: Session) => {
      console.log('Session updated:', updatedSession.id, 'status:', updatedSession.status);
      setSessions(prev => 
        prev.map(s => s.id === updatedSession.id ? updatedSession : s)
      );
    });

    // Handle disconnection
    newSocket.on('disconnect', () => {
      console.log('Disconnected from admin socket');
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, []);

  // Separate fetch function for manual refresh
  const fetchSessions = async () => {
    try {
      const sessionsData = await adminAPI.getSessions();
      setSessions(sessionsData.sessions);
    } catch (err) {
      console.error('Failed to fetch sessions:', err);
    }
  };

  // Fetch initial data
  useEffect(() => {
    const fetchData = async () => {
      try {
        const [sessionsData, statsData] = await Promise.all([
          adminAPI.getSessions(),
          adminAPI.getStats(),
        ]);
        setSessions(sessionsData.sessions);
        setStats(statsData);
      } catch (err) {
        console.error('Failed to fetch admin data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();

    // Refresh stats periodically
    const interval = setInterval(async () => {
      try {
        const statsData = await adminAPI.getStats();
        setStats(statsData);
      } catch (err) {
        console.error('Failed to refresh stats:', err);
      }
    }, 10000);

    return () => clearInterval(interval);
  }, []);

  const handleEndSession = async (sessionId: string) => {
    try {
      await adminAPI.endSession(sessionId);
      setConfirmEndSession(null);
      // Update will come via socket
    } catch (err: any) {
      console.error('Failed to end session:', err);
      setConfirmEndSession(null);
    }
  };

  const filteredSessions = sessions.filter((session) => {
    if (filter === 'active') return session.status === 'active';
    if (filter === 'ended') return session.status === 'ended';
    return true;
  });

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Admin Dashboard</h1>
              <p className="text-gray-600 mt-1">Monitor and manage support sessions</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  fetchSessions();
                  adminAPI.getStats().then(setStats);
                }}
                className="btn-secondary flex items-center gap-2"
                title="Refresh sessions"
              >
                <Activity className="w-4 h-4" />
                Refresh
              </button>
              <button
                onClick={() => navigate('/dashboard')}
                className="btn-secondary"
              >
                Agent Dashboard
              </button>
              <button
                onClick={logout}
                style={{
                  background: 'transparent',
                  border: '1px solid #ddd',
                  padding: '6px 16px',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontSize: 13,
                  color: '#555',
                }}
              >
                Logout
              </button>
            </div>          </div>

          {/* Stats cards */}
          {stats && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="card">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-primary-100 rounded-lg flex items-center justify-center">
                    <Video className="w-6 h-6 text-primary-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Active Sessions</p>
                    <p className="text-2xl font-bold text-gray-900">{stats.activeSessions}</p>
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
                    <Users className="w-6 h-6 text-green-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Connected Participants</p>
                    <p className="text-2xl font-bold text-gray-900">{stats.totalParticipants}</p>
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                    <Activity className="w-6 h-6 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">LiveKit Rooms</p>
                    <p className="text-2xl font-bold text-gray-900">{stats.liveKitRooms}</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Filter tabs */}
        <div className="card mb-6">
          <div className="flex gap-4">
            <button
              onClick={() => setFilter('all')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                filter === 'all'
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              All Sessions
            </button>
            <button
              onClick={() => setFilter('active')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                filter === 'active'
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Active
            </button>
            <button
              onClick={() => setFilter('ended')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                filter === 'ended'
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Ended
            </button>
          </div>
        </div>

        {/* Sessions table */}
        <div className="card">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Sessions</h2>
          {filteredSessions.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              No {filter !== 'all' && filter} sessions found
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Session ID
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Issue
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Status
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Participants
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Created
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {filteredSessions.map((session) => (
                    <tr key={session.id} className="hover:bg-gray-50">
                      <td className="px-4 py-4 text-sm font-mono text-gray-900">
                        {session.id.slice(0, 8)}...
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-700">
                        {session.issueDesc || '—'}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`badge ${
                            session.status === 'active' ? 'badge-green' : 'badge-gray'
                          }`}
                        >
                          {session.status}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-700">
                        {session.participants.length}{' '}
                        {session.liveParticipantCount !== undefined &&
                          `(${session.liveParticipantCount} live)`}
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-700">
                        {new Date(session.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-4 text-sm">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => navigate(`/session/${session.id}/summary`)}
                            className="text-primary-600 hover:text-primary-700 flex items-center gap-1"
                          >
                            <ExternalLink className="w-4 h-4" />
                            {/* BUG 11 FIX: Change button text based on session status */}
                            {session.status === 'active' ? 'Summary' : 'View'}
                          </button>
                          {/* Only show End button for active sessions with live participants */}
                          {session.status === 'active' && session.liveParticipantCount && session.liveParticipantCount > 0 && (
                            <>
                              {confirmEndSession === session.id ? (
                                <div className="flex items-center gap-2">
                                  <span className="text-sm text-gray-600">Confirm?</span>
                                  <button
                                    onClick={() => handleEndSession(session.id)}
                                    className="text-red-600 hover:text-red-700 font-medium text-sm"
                                  >
                                    Yes
                                  </button>
                                  <button
                                    onClick={() => setConfirmEndSession(null)}
                                    className="text-gray-600 hover:text-gray-700 text-sm"
                                  >
                                    No
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setConfirmEndSession(session.id)}
                                  className="text-red-600 hover:text-red-700 flex items-center gap-1"
                                >
                                  <XCircle className="w-4 h-4" />
                                  End
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
