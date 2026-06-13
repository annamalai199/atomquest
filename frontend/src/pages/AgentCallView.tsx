import { useState, useEffect, useRef } from 'react';
import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLiveKitRoom } from '../livekit/useLiveKitRoom';
import { VideoTile } from '../components/VideoTile';
import { ChatPanel, ChatMessage } from '../components/ChatPanel';
import { RecordingControls } from '../components/RecordingControls';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { tokenAPI, chatAPI, recordingAPI, sessionAPI } from '../api/client';
import { Mic, MicOff, Video, VideoOff, PhoneOff, MessageSquare, X, Monitor, MonitorOff } from 'lucide-react';

export const AgentCallView: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const {
    room, // Needed for screen sharing
    isConnecting,
    isConnected,
    error: livekitError,
    localParticipant,
    remoteParticipants,
    connectionQuality,
    permissionDenied, // BUG 5 FIX: Get permission error from hook
    connect,
    disconnect,
    toggleAudio,
    toggleVideo,
    sendDataMessage,
  } = useLiveKitRoom();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [showChat, setShowChat] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [showTimeoutBanner, setShowTimeoutBanner] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);

  // BUG 19 FIX: Prevent React 18 Strict Mode double-mount from creating duplicate participants
  const connectionInitiated = useRef(false);

  // BUG 2 FIX: Track if we were ever connected for disconnect detection
  const wasConnected = useRef(false);
  const sessionEnded = useRef(false);

  // HIGH BUG 8 FIX: Check for customer and show timeout banner
  const hasCustomer = remoteParticipants.length > 0;

  useEffect(() => {
    if (hasCustomer || !isConnected) {
      // Customer joined or not connected yet, clear timeout
      setShowTimeoutBanner(false);
      return;
    }

    // Start 5-minute countdown when agent is alone
    const timeoutTimer = setTimeout(() => {
      setShowTimeoutBanner(true);
    }, 5 * 60 * 1000); // 5 minutes

    return () => clearTimeout(timeoutTimer);
  }, [hasCustomer, isConnected]);

  // Initialize connection
  useEffect(() => {
    // BUG 19 FIX: Guard against React 18 Strict Mode double-mount
    if (connectionInitiated.current) return;
    connectionInitiated.current = true;

    const initConnection = async () => {
      if (!sessionId) return;

      try {
        const sessionToken = sessionStorage.getItem('authToken');
        const participantName = sessionStorage.getItem('participantName') || 'Agent';

        if (!sessionToken) {
          navigate('/');
          return;
        }

        const result = await tokenAPI.getAgentToken(sessionToken, participantName);
        
        sessionStorage.setItem('livekitToken', result.accessToken);
        sessionStorage.setItem('participantId', result.participantId);
        sessionStorage.setItem('userRole', 'agent');

        await connect(result.accessToken, participantName);
      } catch (err: any) {
        console.error('Connection error:', err);
        if (err.response?.status === 403) {
          setPermissionError('You do not have permission to join this session as an agent.');
        } else {
          setPermissionError(err.response?.data?.error || 'Failed to connect to session');
        }
      }
    };

    initConnection();
  }, [sessionId, connect, navigate]);

  // BUG 2 FIX: Detect disconnect after being connected (customer ended session)
  useEffect(() => {
    if (isConnected) {
      wasConnected.current = true;
    }

    // If we disconnect AFTER having been connected = session ended by customer
    if (!isConnected && wasConnected.current && !sessionEnded.current) {
      console.log('Room disconnected — session ended, navigating to summary');
      navigate(`/session/${sessionId}/summary`);
    }
  }, [isConnected, navigate, sessionId]);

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

    const participantName = sessionStorage.getItem('participantName') || 'Agent';
    
    let fileUrl: string | undefined;
    let fileName: string | undefined;
    let fileSize: number | undefined;

    // Upload file if provided
    if (file) {
      try {
        const formData = new FormData();
        formData.append('file', file);

        const response = await fetch(`/api/sessions/${sessionId}/upload`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${sessionStorage.getItem('authToken') || ''}`,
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
          // Continue with text message even if file upload fails
        }
      } catch (err) {
        console.error('File upload error:', err);
      }
    }
    
    const message: ChatMessage = {
      id: Date.now().toString(),
      sender: 'agent',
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
      await chatAPI.sendMessage(sessionId, 'agent', participantName, text);
    } catch (err) {
      console.error('Failed to persist message:', err);
    }
  };

  const handleStartRecording = async () => {
    if (!sessionId) return;

    try {
      const sessionToken = sessionStorage.getItem('authToken');
      if (!sessionToken) return;

      await recordingAPI.startRecording(sessionId, sessionToken);
      setIsRecording(true);
    } catch (err: any) {
      console.error('Failed to start recording:', err);
      // Error will be visible in UI - no alert needed
    }
  };

  const handleStopRecording = async () => {
    if (!sessionId) return;

    try {
      const sessionToken = sessionStorage.getItem('authToken');
      if (!sessionToken) return;

      await recordingAPI.stopRecording(sessionId, sessionToken);
      setIsRecording(false);
    } catch (err: any) {
      console.error('Failed to stop recording:', err);
      // Error will be visible in UI - no alert needed
    }
  };

  const toggleScreenShare = async () => {
    if (!room) return;
    try {
      const enabled = room.localParticipant.isScreenShareEnabled;
      await room.localParticipant.setScreenShareEnabled(!enabled);
      setIsScreenSharing(!enabled);
    } catch (err) {
      console.error('Screen share failed:', err);
    }
  };

  const handleEndCall = () => {
    setShowEndConfirm(true);
  };

  const confirmEndCall = async () => {
    try {
      setShowEndConfirm(false);
      sessionEnded.current = true;
      if (!sessionId) return;

      // STEP 1: Auto-stop recording if active (BUG 4 & BUG 6 fix)
      if (isRecording) {
        try {
          await handleStopRecording();
        } catch (e) {
          console.error('Stop recording error:', e);
        }
      }

      // STEP 2: End session in backend — marks status='ended' in DB
      try {
        await sessionAPI.endSession(sessionId);
      } catch (e) {
        console.error('End session error:', e);
      }

      // STEP 3: Disconnect from LiveKit
      await disconnect();

      // STEP 4: Navigate to summary
      navigate(`/session/${sessionId}/summary`);
    } catch (err) {
      console.error('Error ending call:', err);
      await disconnect();
      navigate(`/session/${sessionId}/summary`);
    }
  };

  if (permissionError && !sessionEnded.current) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
        <div className="card max-w-md text-center">
          <h2 className="text-2xl font-bold text-red-600 mb-4">Permission Denied</h2>
          <p className="text-gray-600 mb-6">{permissionError}</p>
          <button onClick={() => navigate('/')} className="btn-primary">
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (isConnecting || !isConnected) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-center text-white">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-white mx-auto mb-4"></div>
          <p className="text-xl">{isConnecting ? 'Connecting...' : 'Establishing connection...'}</p>
          {livekitError && (
            <p className="text-red-400 mt-2">{livekitError}</p>
          )}
        </div>
      </div>
    );
  }

  return (
    // BUG 22 FIX: Clean Google Meet-inspired UI - black video area, white/light UI
    <div className="h-screen overflow-hidden bg-white flex flex-col">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-4">
          <h1 className="text-base font-medium text-gray-900">Support Session</h1>
          <ConnectionBadge quality={connectionQuality.quality} />
          {isRecording && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-red-50 text-red-700 text-xs font-medium rounded-full">
              <div className="w-2 h-2 bg-red-600 rounded-full"></div>
              Recording
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-gray-500">
            {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
          <RecordingControls
            isRecording={isRecording}
            onStartRecording={handleStartRecording}
            onStopRecording={handleStopRecording}
          />
        </div>
      </div>

      {/* HIGH BUG 8 FIX: Waiting status banner */}
      {!hasCustomer && (
        <div className="bg-blue-50 border-b border-blue-200 px-6 py-3 text-blue-900 text-center flex-shrink-0">
          <p className="text-sm font-medium">Waiting for customer to join...</p>
        </div>
      )}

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

      {/* HIGH BUG 8 FIX: Timeout warning banner */}
      {showTimeoutBanner && !hasCustomer && (
        <div className="bg-yellow-50 border-b border-yellow-200 px-6 py-4 flex-shrink-0">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <div className="text-yellow-900">
              <p className="font-medium text-sm">Customer hasn't joined after 5 minutes</p>
              <p className="text-xs text-yellow-700">You can end the session or keep waiting</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleEndCall}
                className="px-3 py-1.5 bg-yellow-600 text-white text-sm rounded-lg hover:bg-yellow-700"
              >
                End Session
              </button>
              <button
                onClick={() => setShowTimeoutBanner(false)}
                className="px-3 py-1.5 bg-white border border-yellow-300 text-yellow-900 text-sm rounded-lg hover:bg-yellow-50"
              >
                Keep Waiting
              </button>
            </div>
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

          {/* Local screen share tile — shown when agent is sharing screen */}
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

          {/* Remote camera tiles */}
          {remoteParticipants.map((participant) => (
            <div key={`cam-${participant.participant.identity}`} style={{ flex: 1, minWidth: '200px' }}>
              <VideoTile
                videoTrack={participant.videoTrack}
                audioTrack={participant.audioTrack}
                participantName={participant.participant.name || 'Participant'}
                isMuted={participant.isMuted}
                isVideoOff={participant.isVideoOff}
              />
            </div>
          ))}

          {/* Remote screen share tiles — shown when customer is sharing their screen */}
          {remoteParticipants.filter(p => p.screenTrack).map((participant) => (
            <div key={`screen-${participant.participant.identity}`} style={{ flex: 2, minWidth: '300px' }}>
              <VideoTile
                screenTrack={participant.screenTrack}
                audioTrack={undefined}
                participantName={participant.participant.name || 'Participant'}
                isScreenShare
                isMuted={participant.isMuted}
                isVideoOff={false}
              />
            </div>
          ))}

          {remoteParticipants.length === 0 && (
            <div style={{ flex: 1, background: '#1f2937', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <p style={{ color: '#9ca3af' }}>Waiting for customer to join...</p>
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
              currentUserRole="agent"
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

        <button
          onClick={toggleScreenShare}
          className={`p-3 rounded-full ${
            isScreenSharing ? 'bg-blue-600 hover:bg-blue-700' : 'bg-gray-700 hover:bg-gray-600'
          } text-white`}
          title={isScreenSharing ? 'Stop sharing' : 'Share screen'}
        >
          {isScreenSharing ? <MonitorOff className="w-5 h-5" /> : <Monitor className="w-5 h-5" />}
        </button>

        <div className="w-px h-8 bg-gray-600 mx-1"></div>

        <button
          onClick={handleEndCall}
          className="p-3 rounded-full bg-red-600 hover:bg-red-700 text-white"
          title="End call"
        >
          <PhoneOff className="w-5 h-5" />
        </button>
      </div>

      {/* BUG 2 FIX: Inline confirmation modal */}
      {showEndConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-30 flex items-center justify-center" style={{ zIndex: 200 }}>
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full mx-4 shadow-xl">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">End Session?</h3>
            <p className="text-gray-600 text-sm mb-6">This will end the session for all participants.</p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowEndConfirm(false)}
                className="px-4 py-2 bg-gray-100 text-gray-700 text-sm rounded-lg hover:bg-gray-200"
              >
                Cancel
              </button>
              <button
                onClick={confirmEndCall}
                className="px-4 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700"
              >
                End Session
              </button>
            </div>
          </div>
        </div>
      )}


    </div>
  );
};
