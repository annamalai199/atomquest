import { useState, useEffect, useRef } from 'react';
import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLiveKitRoom } from '../livekit/useLiveKitRoom';
import { VideoTile } from '../components/VideoTile';
import { ChatPanel, ChatMessage } from '../components/ChatPanel';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { chatAPI } from '../api/client';
import { Mic, MicOff, Video, VideoOff, MessageSquare, X, PhoneOff } from 'lucide-react';

export const CustomerCallView: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const {
    isConnecting,
    isConnected,
    error: livekitError,
    localParticipant,
    remoteParticipants,
    connectionQuality,
    permissionDenied, // BUG 5 FIX: Get permission error from hook
    disconnectReason, // BUG 13 FIX: Get disconnect reason
    connect,
    disconnect,
    toggleAudio,
    toggleVideo,
    sendDataMessage,
  } = useLiveKitRoom();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [showChat, setShowChat] = useState(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  
  // BUG 13 FIX: Track if we were ever connected
  const wasConnected = useRef(false);
  
  // BUG 19 FIX: Prevent React 18 Strict Mode double-mount from creating duplicate participants
  const connectionInitiated = useRef(false);

  const handleLeaveCall = () => {
    // BUG 3 FIX: Show inline confirmation instead of window.confirm
    setShowLeaveConfirm(true);
  };

  const confirmLeaveCall = async () => {
    setShowLeaveConfirm(false);
    
    // BUG 23 FIX: Customer leaving should NOT end the session - only mark participant as left
    try {
      if (sessionId) {
        const participantName = sessionStorage.getItem('participantName') || 'Customer';
        await fetch(`/api/sessions/${sessionId}/participant-leave`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: 'customer', name: participantName }),
        });
      }
    } catch (err) {
      console.error('Failed to notify backend of leave:', err);
      // Continue with disconnect even if API call fails
    }
    
    await disconnect();
    // Redirect to receipt with "left voluntarily" context
    navigate(`/receipt/${sessionId}`, { state: { leftVoluntarily: true } });
  };

  // ROUND 6 FIX: Handle disconnection after successful connection
  // When agent ends session, customer gets disconnected and should see receipt
  useEffect(() => {
    if (isConnected) {
      wasConnected.current = true;
    }
    
    // If we disconnect after having been connected, redirect to receipt
    // (This happens when agent ends the session)
    if (!isConnected && wasConnected.current) {
      console.log('Disconnected after connection - session ended by agent');
      navigate(`/receipt/${sessionId}`, { state: { endedByAgent: true } });
    }
  }, [isConnected, navigate, sessionId]);

  // Initialize connection
  useEffect(() => {
    // BUG 19 FIX: Guard against React 18 Strict Mode double-mount
    if (connectionInitiated.current) return;
    connectionInitiated.current = true;

    const initConnection = async () => {
      try {
        const token = sessionStorage.getItem('livekitToken');
        const participantName = sessionStorage.getItem('participantName') || 'Customer';

        // BUG 12 FIX: Better error handling for missing token
        if (!token) {
          console.error('Missing LiveKit token - customer must use invite link');
          setPermissionError('Invalid session. Please use the invite link provided by support.');
          return;
        }

        // BUG 10 FIX: Warn if using default participant name
        if (participantName === 'Customer') {
          console.warn('Using default participantName "Customer" - customer should provide their name');
        }

        await connect(token, participantName);
      } catch (err: any) {
        console.error('Connection error:', err);
        setPermissionError(err.message || 'Failed to connect to session');
      }
    };

    initConnection();
  }, [connect]);

  // Listen for chat messages via data channel
  useEffect(() => {
    const handleDataMessage = (event: CustomEvent) => {
      const data = event.detail;
      if (data.type === 'chat') {
        setMessages((prev) => [...prev, data.message]);
      }
    };

    window.addEventListener('livekit-data', handleDataMessage as EventListener);
    return () => {
      window.removeEventListener('livekit-data', handleDataMessage as EventListener);
    };
  }, []);

  const handleSendMessage = async (text: string, file?: File) => {
    if (!sessionId) return;

    const participantName = sessionStorage.getItem('participantName') || 'Customer';
    
    let fileUrl: string | undefined;
    let fileName: string | undefined;
    let fileSize: number | undefined;

    // Upload file if provided
    if (file) {
      try {
        const formData = new FormData();
        formData.append('file', file);

        const token = localStorage.getItem('support_auth');
        const authData = token ? JSON.parse(token) : {};

        const response = await fetch(`/api/sessions/${sessionId}/upload`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${authData.token || ''}`,
          },
          body: formData,
        });

        if (response.ok) {
          const data = await response.json();
          fileUrl = data.fileUrl;
          fileName = data.fileName;
          fileSize = data.fileSize;
        } else {
          console.error('File upload failed');
        }
      } catch (err) {
        console.error('File upload error:', err);
      }
    }
    
    const message: ChatMessage = {
      id: Date.now().toString(),
      sender: 'customer',
      senderName: participantName,
      text,
      sentAt: new Date().toISOString(),
      fileUrl,
      fileName,
      fileSize,
    };

    // Add to local state
    setMessages((prev) => [...prev, message]);

    // Send via data channel
    await sendDataMessage({ type: 'chat', message });

    // Persist to backend
    try {
      await chatAPI.sendMessage(sessionId, 'customer', participantName, text);
    } catch (err) {
      console.error('Failed to persist message:', err);
    }
  };

  // BUG 13 FIX: Only show error if we never connected OR permission error
  if (permissionError || (livekitError && !wasConnected.current)) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
        <div className="card max-w-md text-center">
          <h2 className="text-2xl font-bold text-red-600 mb-4">Connection Error</h2>
          <p className="text-gray-600 mb-6">{permissionError || livekitError}</p>
          <p className="text-sm text-gray-500">
            Please contact support for a valid session link.
          </p>
        </div>
      </div>
    );
  }

  // BUG 13 FIX: Only show connecting if we haven't been connected yet
  if ((isConnecting || !isConnected) && !wasConnected.current) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-center text-white">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-white mx-auto mb-4"></div>
          <p className="text-xl">{isConnecting ? 'Connecting to support...' : 'Establishing connection...'}</p>
        </div>
      </div>
    );
  }

  return (
    // BUG 22 FIX: Clean Google Meet-inspired UI
    <div className="h-screen overflow-hidden bg-white flex flex-col">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-4">
          <h1 className="text-base font-medium text-gray-900">Support Session</h1>
          <ConnectionBadge quality={connectionQuality.quality} />
        </div>
        <span className="text-sm text-gray-500">
          {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>

      {/* BUG 5 FIX: Permission denied banner */}
      {permissionDenied && (
        <div className="bg-red-50 border-b border-red-200 px-6 py-4 flex-shrink-0">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <div className="text-red-900">
              <p className="font-medium text-sm">Camera/Microphone Access Blocked</p>
              <p className="text-xs text-red-700">{permissionDenied}</p>
            </div>
            <button
              onClick={() => window.location.reload()}
              className="px-3 py-1.5 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Main content - BLACK video area */}
      <div className="flex-1 flex bg-black overflow-hidden min-h-0">
        {/* Video grid — always horizontal row, tiles shrink to fit */}
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'row',
            gap: '12px',
            alignItems: 'stretch',
            minHeight: 0,
            paddingBottom: '80px', // clear fixed control bar
            overflowX: 'auto',
            padding: '12px',
          }}
        >
          {/* Remote camera tiles (agent) */}
          {remoteParticipants.map((participant) => (
            <div key={`cam-${participant.participant.identity}`} style={{ flex: 1, minWidth: '200px' }}>
              <VideoTile
                videoTrack={participant.videoTrack}
                audioTrack={participant.audioTrack}
                participantName={participant.participant.name || 'Support Agent'}
                isMuted={participant.isMuted}
                isVideoOff={participant.isVideoOff}
              />
            </div>
          ))}

          {/* Remote screen share tiles — shown when agent is sharing their screen */}
          {remoteParticipants.filter(p => p.screenTrack).map((participant) => (
            <div key={`screen-${participant.participant.identity}`} style={{ flex: 2, minWidth: '300px' }}>
              <VideoTile
                screenTrack={participant.screenTrack}
                audioTrack={undefined}
                participantName={participant.participant.name || 'Support Agent'}
                isScreenShare
                isMuted={participant.isMuted}
                isVideoOff={false}
              />
            </div>
          ))}

          {/* Local camera tile */}
          {localParticipant && (
            <div style={{ flex: 1, minWidth: '200px' }}>
              <VideoTile
                videoTrack={localParticipant.videoTrack}
                audioTrack={undefined}
                participantName={localParticipant.participant.name || 'You'}
                isLocal
                isMuted={localParticipant.isMuted}
                isVideoOff={localParticipant.isVideoOff}
              />
            </div>
          )}

          {/* Local screen share tile — if customer is sharing */}
          {localParticipant?.screenTrack && (
            <div style={{ flex: 2, minWidth: '300px' }}>
              <VideoTile
                screenTrack={localParticipant.screenTrack}
                participantName={localParticipant.participant.name || 'You'}
                isLocal
                isScreenShare
                isMuted={localParticipant.isMuted}
                isVideoOff={false}
              />
            </div>
          )}

          {remoteParticipants.length === 0 && (
            <div style={{ flex: 1, background: '#1f2937', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <p style={{ color: '#9ca3af' }}>Waiting for support agent to join...</p>
            </div>
          )}
        </div>

        {/* Chat panel */}
        {showChat && (
          <div className="w-[300px] flex-shrink-0 h-full">
            <ChatPanel
              messages={messages}
              onSendMessage={handleSendMessage}
              sessionId={sessionId}
              currentUserRole="customer"
            />
          </div>
        )}
      </div>

      {/* Controls - inline bar at bottom */}
      <div className="bg-gray-900 px-4 py-3 flex items-center justify-center gap-2 flex-shrink-0">
        <button
          onClick={toggleAudio}
          className={`p-3 rounded-full ${
            localParticipant?.isMuted ? 'bg-red-600 hover:bg-red-700' : 'bg-gray-700 hover:bg-gray-600'
          } text-white`}
          title={localParticipant?.isMuted ? 'Unmute' : 'Mute'}
        >
          {localParticipant?.isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        <button
          onClick={toggleVideo}
          className={`p-3 rounded-full ${
            localParticipant?.isVideoOff ? 'bg-red-600 hover:bg-red-700' : 'bg-gray-700 hover:bg-gray-600'
          } text-white`}
          title={localParticipant?.isVideoOff ? 'Turn on camera' : 'Turn off camera'}
        >
          {localParticipant?.isVideoOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
        </button>

        <button
          onClick={() => setShowChat(!showChat)}
          className={`p-3 rounded-full ${
            showChat ? 'bg-blue-600 hover:bg-blue-700' : 'bg-gray-700 hover:bg-gray-600'
          } text-white`}
          title={showChat ? 'Close chat' : 'Open chat'}
        >
          {showChat ? <X className="w-5 h-5" /> : <MessageSquare className="w-5 h-5" />}
        </button>

        <div className="w-px h-8 bg-gray-600 mx-1"></div>

        <button
          onClick={handleLeaveCall}
          className="p-3 rounded-full bg-red-600 hover:bg-red-700 text-white"
          title="Leave call"
        >
          <PhoneOff className="w-5 h-5" />
        </button>
      </div>

      {/* BUG 3 FIX: Inline confirmation modal */}
      {showLeaveConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-30 flex items-center justify-center" style={{ zIndex: 200 }}>
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full mx-4 shadow-xl">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Leave Call?</h3>
            <p className="text-gray-600 text-sm mb-6">Are you sure you want to leave this call?</p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowLeaveConfirm(false)}
                className="px-4 py-2 bg-gray-100 text-gray-700 text-sm rounded-lg hover:bg-gray-200"
              >
                Cancel
              </button>
              <button
                onClick={confirmLeaveCall}
                className="px-4 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700"
              >
                Leave Call
              </button>
            </div>
          </div>
        </div>
      )}


    </div>
  );
};
