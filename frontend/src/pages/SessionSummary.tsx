import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { sessionAPI } from '../api/client';
import { Timeline, TimelineEvent } from '../components/Timeline';
import { ChatMessage } from '../components/ChatPanel';
import { Clock, MessageSquare, Video, Download, ArrowLeft } from 'lucide-react';

interface SessionData {
  session: {
    id: string;
    roomName: string;
    issueDesc: string | null;
    status: string;
    createdAt: string;
    endedAt: string | null;
    recordingStatus: string | null;
    recordingUrl: string | null;
  };
  participants: Array<{
    id: string;
    role: string;
    name: string;
    joinedAt: string | null;
    leftAt: string | null;
  }>;
  messages: ChatMessage[];
  events: TimelineEvent[];
}

export const SessionSummary: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sessionData, setSessionData] = useState<SessionData | null>(null);
  const [liveDuration, setLiveDuration] = useState<number>(0);

  // MEDIUM BUG 11 FIX: Live duration calculation for active sessions
  useEffect(() => {
    if (!sessionData || sessionData.session.status !== 'active') {
      return;
    }

    const startTime = new Date(sessionData.session.createdAt).getTime();
    
    const updateDuration = () => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      setLiveDuration(elapsed);
    };

    // Update immediately
    updateDuration();

    // Update every second
    const interval = setInterval(updateDuration, 1000);
    return () => clearInterval(interval);
  }, [sessionData?.session.status, sessionData?.session.createdAt]);

  // HIGH BUG 6 FIX: Poll for recording status while processing
  useEffect(() => {
    if (!sessionData || sessionData.session.recordingStatus !== 'processing') {
      return;
    }

    const pollInterval = setInterval(async () => {
      if (!sessionId) return;
      
      try {
        const data = await sessionAPI.getSessionSummary(sessionId);
        setSessionData(data);
        
        // BUG 12 FIX: Stop polling for any non-processing status
        if (data.session.recordingStatus !== 'processing') {
          clearInterval(pollInterval);
        }
      } catch (err) {
        console.error('Error polling for recording status:', err);
      }
    }, 5000); // Poll every 5 seconds

    return () => clearInterval(pollInterval);
  }, [sessionId, sessionData?.session.recordingStatus]);

  useEffect(() => {
    const fetchSummary = async () => {
      if (!sessionId) return;

      try {
        const data = await sessionAPI.getSessionSummary(sessionId);
        setSessionData(data);
      } catch (err: any) {
        setError(err.response?.data?.error || 'Failed to load session summary');
      } finally {
        setLoading(false);
      }
    };

    fetchSummary();
  }, [sessionId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading session summary...</p>
        </div>
      </div>
    );
  }

  if (error || !sessionData) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="card max-w-md text-center">
          <h2 className="text-2xl font-bold text-red-600 mb-4">Error</h2>
          <p className="text-gray-600 mb-6">{error || 'Session not found'}</p>
          <button onClick={() => navigate('/')} className="btn-primary">
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const { session, participants, messages, events } = sessionData;

  // MEDIUM BUG 11 FIX: Format duration properly
  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    if (mins < 1) return '< 1 min';
    if (mins === 1) return '1 min';
    return `${mins} min`;
  };

  // Calculate duration based on session status
  const durationSeconds = session.status === 'active'
    ? liveDuration
    : session.endedAt
    ? Math.floor((new Date(session.endedAt).getTime() - new Date(session.createdAt).getTime()) / 1000)
    : 0;

  const durationDisplay = formatDuration(durationSeconds);

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <button
            onClick={() => navigate('/admin')}
            className="btn-secondary flex items-center gap-2 mb-4"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Admin Dashboard
          </button>
          <h1 className="text-3xl font-bold text-gray-900">Session Summary</h1>
          <p className="text-gray-600 mt-1">
            {new Date(session.createdAt).toLocaleString()} · {durationDisplay}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main content */}
          <div className="lg:col-span-2 space-y-6">
            {/* Session info */}
            <div className="card">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h2 className="text-xl font-bold text-gray-900">Session Details</h2>
                  {session.issueDesc && (
                    <p className="text-gray-600 mt-2">{session.issueDesc}</p>
                  )}
                </div>
                <span
                  className={`badge ${
                    session.status === 'active' ? 'badge-green' : 'badge-gray'
                  }`}
                >
                  {session.status}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 mt-4">
                <div>
                  <p className="text-sm text-gray-600">Session ID</p>
                  <p className="font-mono text-sm">{session.id.slice(0, 8)}...</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Duration</p>
                  <p className="font-semibold">{durationDisplay}</p>
                </div>
              </div>
            </div>

            {/* Participants */}
            <div className="card">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Participants</h2>
              <div className="space-y-3">
                {participants.map((participant) => (
                  <div
                    key={participant.id}
                    className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                  >
                    <div>
                      <p className="font-medium text-gray-900">{participant.name}</p>
                      <p className="text-sm text-gray-600 capitalize">{participant.role}</p>
                    </div>
                    <div className="text-right text-sm text-gray-600">
                      {participant.joinedAt && (
                        <p>Joined: {new Date(participant.joinedAt).toLocaleTimeString()}</p>
                      )}
                      {participant.leftAt && (
                        <p>Left: {new Date(participant.leftAt).toLocaleTimeString()}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Timeline */}
            <div className="card">
              <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
                <Clock className="w-5 h-5" />
                Timeline
              </h2>
              <Timeline events={events} />
            </div>

            {/* Chat transcript */}
            {messages.length > 0 && (
              <div className="card">
                <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
                  <MessageSquare className="w-5 h-5" />
                  Chat Transcript
                </h2>
                <div className="space-y-3">
                  {messages.map((message) => (
                    <div key={message.id} className="border-l-4 border-primary-600 pl-4">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium text-gray-900">{message.senderName}</span>
                        <span className="text-xs text-gray-500">
                          {new Date(message.sentAt).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="text-gray-700">{message.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Recording */}
            <div className="card">
              <h3 className="font-bold text-gray-900 mb-3 flex items-center gap-2">
                <Video className="w-5 h-5" />
                Recording
              </h3>
              
              {/* HIGH BUG 6 FIX: Add video player and download link */}
              {session.recordingStatus === 'ready' && session.recordingUrl ? (
                <div className="space-y-3">
                  <p className="text-sm text-green-600 font-medium">✓ Recording available</p>
                  
                  {/* Video Player */}
                  <video
                    src={session.recordingUrl}
                    controls
                    className="w-full rounded-lg bg-black"
                    style={{ maxHeight: '300px' }}
                  >
                    Your browser does not support video playback.
                  </video>
                  
                  {/* Download Button */}
                  <a
                    href={session.recordingUrl}
                    download={`session-${sessionId}.mp4`}
                    className="btn-primary w-full flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    Download Recording
                  </a>
                </div>
              ) : session.recordingStatus === 'recording' ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-red-600 rounded-full animate-pulse"></div>
                    <p className="text-sm text-gray-700 font-medium">Recording in progress</p>
                  </div>
                  <p className="text-xs text-gray-500">Stop the recording to process it</p>
                </div>
              ) : session.recordingStatus === 'processing' ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary-600"></div>
                    <p className="text-sm text-gray-700 font-medium">Processing recording...</p>
                  </div>
                  <p className="text-xs text-gray-500">Check back shortly — this page updates automatically</p>
                </div>
              ) : session.recordingStatus === 'failed' ? (
                <div className="space-y-2">
                  <p className="text-sm text-red-600 font-medium">✗ Recording failed</p>
                  <p className="text-xs text-gray-500">The recording could not be processed. Please try starting a new session.</p>
                </div>
              ) : (
                <p className="text-sm text-gray-600">No recording for this session</p>
              )}
            </div>

            {/* Statistics */}
            <div className="card">
              <h3 className="font-bold text-gray-900 mb-3">Statistics</h3>
              <div className="space-y-3">
                <div>
                  <p className="text-sm text-gray-600">Total Messages</p>
                  <p className="text-2xl font-bold text-primary-600">{messages.length}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Events Logged</p>
                  <p className="text-2xl font-bold text-primary-600">{events.length}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Participants</p>
                  <p className="text-2xl font-bold text-primary-600">{participants.length}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
