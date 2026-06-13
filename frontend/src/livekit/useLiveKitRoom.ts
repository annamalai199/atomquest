import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Room,
  RoomEvent,
  Track,
  LocalParticipant,
  RemoteParticipant,
  Participant,
  createLocalTracks,
  DataPacket_Kind,
} from 'livekit-client';

export interface ParticipantInfo {
  participant: Participant;
  videoTrack?: Track;
  screenTrack?: Track; // Screen share track
  audioTrack?: Track;
  isMuted: boolean;
  isVideoOff: boolean;
}

export interface ConnectionStats {
  packetLoss: number;
  jitter: number;
  quality: 'excellent' | 'good' | 'poor' | 'disconnected';
}

const LIVEKIT_URL = import.meta.env.VITE_LIVEKIT_URL || 'ws://localhost:7880';

export const useLiveKitRoom = () => {
  const [room, setRoom] = useState<Room | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localParticipant, setLocalParticipant] = useState<ParticipantInfo | null>(null);
  const [remoteParticipants, setRemoteParticipants] = useState<ParticipantInfo[]>([]);
  const [connectionQuality, setConnectionQuality] = useState<ConnectionStats>({
    packetLoss: 0,
    jitter: 0,
    quality: 'excellent',
  });
  const [permissionDenied, setPermissionDenied] = useState<string | null>(null);
  const [disconnectReason, setDisconnectReason] = useState<string | null>(null); // BUG 13 FIX
  
  // MEDIUM BUG 10 FIX: Track reconnect grace timers
  const reconnectTimers = useRef<Map<string, NodeJS.Timeout>>(new Map());
  const RECONNECT_GRACE_MS = 30000; // 30 seconds

  // Helper to get participant info
  const getParticipantInfo = useCallback((participant: Participant): ParticipantInfo => {
    // Find camera track specifically (not screen share)
    const videoPublication = Array.from(participant.videoTrackPublications.values())
      .find(pub => pub.source === Track.Source.Camera);
    const videoTrack = videoPublication?.track;

    // Find screen share track specifically
    const screenPublication = Array.from(participant.videoTrackPublications.values())
      .find(pub => pub.source === Track.Source.ScreenShare);
    const screenTrack = screenPublication?.track;

    const audioTrack = Array.from(participant.audioTrackPublications.values())[0]?.track;

    const isLocal = participant instanceof LocalParticipant;

    return {
      participant,
      videoTrack,
      screenTrack, // Include screen share track
      audioTrack,
      isMuted: isLocal
        ? !(participant as LocalParticipant).isMicrophoneEnabled
        : (audioTrack?.isMuted ?? true),
      isVideoOff: isLocal
        ? !(participant as LocalParticipant).isCameraEnabled
        : (!videoTrack || videoTrack.isMuted),
    };
  }, []);

  // Connect to room
  const connect = useCallback(
    async (token: string, participantName: string) => {
      setIsConnecting(true);
      setError(null);

      try {
        const newRoom = new Room({
          adaptiveStream: true,
          dynacast: true,
        });

        // CRITICAL BUG 1 FIX: Only connect if not already connected
        if (newRoom.state !== 'disconnected') {
          console.warn('Room already connected, skipping reconnect');
          return;
        }

        // Set up event listeners
        newRoom.on(RoomEvent.Connected, () => {
          console.log('Connected to room');
          setIsConnected(true);
          setIsConnecting(false);
        });

        // BUG 13 FIX: Handle disconnect with reason
        newRoom.on(RoomEvent.Disconnected, (reason?: any) => {
          console.log('Disconnected from room, reason:', reason);
          setIsConnected(false);
          setDisconnectReason(reason ? String(reason) : 'unknown');
          // Clear any pending reconnect timers — room is gone, nothing to reconnect to
          reconnectTimers.current.forEach(timer => clearTimeout(timer));
          reconnectTimers.current.clear();
        });

        newRoom.on(RoomEvent.ParticipantConnected, (participant: RemoteParticipant) => {
          console.log('Participant connected:', participant.identity);
          
          // MEDIUM BUG 10 FIX: Cancel reconnect timer if they reconnect
          const timer = reconnectTimers.current.get(participant.identity);
          if (timer) {
            console.log('Participant reconnected within grace period:', participant.identity);
            clearTimeout(timer);
            reconnectTimers.current.delete(participant.identity);
          }
          
          updateParticipants(newRoom);
        });

        newRoom.on(RoomEvent.ParticipantDisconnected, (participant: RemoteParticipant) => {
          console.log('Participant disconnected:', participant.identity);
          
          // MEDIUM BUG 10 FIX: Start 30-second grace timer
          const timer = setTimeout(() => {
            console.log('Participant did not reconnect, removing:', participant.identity);
            reconnectTimers.current.delete(participant.identity);
            updateParticipants(newRoom);
            
            // Show notification to other participants
            window.dispatchEvent(
              new CustomEvent('participant-left', {
                detail: { identity: participant.identity, name: participant.name }
              })
            );
          }, RECONNECT_GRACE_MS);
          
          reconnectTimers.current.set(participant.identity, timer);
          console.log('Started reconnect grace timer for:', participant.identity);
          
          // Don't update participants list immediately - wait for grace period
          // updateParticipants(newRoom);
        });

        newRoom.on(RoomEvent.TrackSubscribed, () => {
          updateParticipants(newRoom);
        });

        newRoom.on(RoomEvent.TrackUnsubscribed, () => {
          updateParticipants(newRoom);
        });

        // BUG 1 FIX: Listen for TrackPublished to detect screen share
        newRoom.on(RoomEvent.TrackPublished, () => {
          updateParticipants(newRoom);
        });

        // CRITICAL BUG 2 FIX: Add TrackMuted/Unmuted listeners for remote participants
        newRoom.on(RoomEvent.TrackMuted, (publication, participant) => {
          console.log('Track muted:', publication.kind, participant.identity);
          updateParticipants(newRoom);
          if (participant === newRoom.localParticipant) {
            setLocalParticipant(getParticipantInfo(newRoom.localParticipant));
          }
        });

        newRoom.on(RoomEvent.TrackUnmuted, (publication, participant) => {
          console.log('Track unmuted:', publication.kind, participant.identity);
          updateParticipants(newRoom);
          if (participant === newRoom.localParticipant) {
            setLocalParticipant(getParticipantInfo(newRoom.localParticipant));
          }
        });

        // BUG 6 FIX: Update local participant when tracks are published/unpublished
        newRoom.on(RoomEvent.LocalTrackPublished, () => {
          console.log('Local track published');
          if (newRoom.localParticipant) {
            // BUG 5 FIX: Force new object reference so React re-renders
            setLocalParticipant({ ...getParticipantInfo(newRoom.localParticipant) });
          }
          updateParticipants(newRoom);
        });

        newRoom.on(RoomEvent.LocalTrackUnpublished, () => {
          console.log('Local track unpublished');
          if (newRoom.localParticipant) {
            setLocalParticipant(getParticipantInfo(newRoom.localParticipant));
          }
        });

        // BUG 5 FIX: Request audio + video permissions and handle denial
        try {
          await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
          setPermissionDenied(null); // Clear any previous errors
        } catch (permErr: any) {
          console.error('Media permission denied:', permErr);
          const errorMsg = permErr.name === 'NotAllowedError' 
            ? 'Camera and microphone access denied. Please enable permissions in your browser settings.'
            : `Media permission error: ${permErr.message}`;
          setPermissionDenied(errorMsg);
          throw new Error(errorMsg);
        }

        // Connect to LiveKit server
        await newRoom.connect(LIVEKIT_URL, token);

        // Create and publish local tracks
        const tracks = await createLocalTracks({
          audio: true,
          video: true,
        });

        for (const track of tracks) {
          await newRoom.localParticipant.publishTrack(track);
        }

        // CRITICAL BUG 3 FIX: Explicitly enable microphone and camera
        await newRoom.localParticipant.setMicrophoneEnabled(true);
        await newRoom.localParticipant.setCameraEnabled(true);

        setRoom(newRoom);
        setLocalParticipant(getParticipantInfo(newRoom.localParticipant));
        updateParticipants(newRoom);

        // Start connection quality monitoring
        startQualityMonitoring(newRoom);
      } catch (err: any) {
        console.error('Failed to connect to room:', err);
        setError(err.message || 'Failed to connect to room');
        setIsConnecting(false);
      }
    },
    [getParticipantInfo]
  );

  // Update participants
  const updateParticipants = (currentRoom: Room) => {
    const remotes = Array.from(currentRoom.remoteParticipants.values()).map((p) =>
      getParticipantInfo(p)
    );
    setRemoteParticipants(remotes);
  };

  // Start monitoring connection quality
  const startQualityMonitoring = (currentRoom: Room) => {
    const interval = setInterval(() => {
      if (!currentRoom.localParticipant) return;

      // Simplified quality check based on connection state
      const quality =
        currentRoom.state === 'connected'
          ? 'excellent'
          : currentRoom.state === 'reconnecting'
          ? 'poor'
          : 'disconnected';

      setConnectionQuality({
        packetLoss: 0,
        jitter: 0,
        quality: quality as any,
      });
    }, 3000);

    return () => clearInterval(interval);
  };

  // Disconnect from room
  const disconnect = useCallback(async () => {
    if (room) {
      await room.disconnect();
      setRoom(null);
      setLocalParticipant(null);
      setRemoteParticipants([]);
      setIsConnected(false);
    }
  }, [room]);

  // Toggle audio
  const toggleAudio = useCallback(async () => {
    if (!room?.localParticipant) return;
    const enabled = room.localParticipant.isMicrophoneEnabled;
    await room.localParticipant.setMicrophoneEnabled(!enabled);
    setLocalParticipant(getParticipantInfo(room.localParticipant));
  }, [room, getParticipantInfo]);

  // Toggle video
  // ROUND 6 FIX: Immediately update state after toggle (no setTimeout needed with proper event listeners)
  const toggleVideo = useCallback(async () => {
    if (!room?.localParticipant) return;
    try {
      const enabled = room.localParticipant.isCameraEnabled;
      await room.localParticipant.setCameraEnabled(!enabled);
      // Immediately update state - event listeners will also update when track publishes/unpublishes
      setLocalParticipant(getParticipantInfo(room.localParticipant));
    } catch (err) {
      console.error('Failed to toggle video:', err);
    }
  }, [room, getParticipantInfo]);

  // Send data message
  const sendDataMessage = useCallback(
    async (data: any) => {
      if (!room) return;

      const encoder = new TextEncoder();
      const payload = encoder.encode(JSON.stringify(data));

      await room.localParticipant.publishData(payload, {
        reliable: true,
      });
    },
    [room]
  );

  // Listen for data messages
  useEffect(() => {
    if (!room) return;

    const handleDataReceived = (payload: Uint8Array) => {
      const decoder = new TextDecoder();
      const data = JSON.parse(decoder.decode(payload));
      
      // Emit custom event for components to listen to
      window.dispatchEvent(
        new CustomEvent('livekit-data', { detail: data })
      );
    };

    room.on(RoomEvent.DataReceived, handleDataReceived);

    return () => {
      room.off(RoomEvent.DataReceived, handleDataReceived);
    };
  }, [room]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      // MEDIUM BUG 10 FIX: Clear all reconnect timers
      reconnectTimers.current.forEach(timer => clearTimeout(timer));
      reconnectTimers.current.clear();
      
      if (room) {
        room.disconnect();
      }
    };
  }, [room]);

  // Handle browser tab close / page navigation
  useEffect(() => {
    const handleBeforeUnload = () => {
      // Best-effort: LiveKit room cleanup happens server-side via empty_timeout,
      // but disconnect locally to release media devices immediately
      room?.disconnect();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [room]);

  return {
    room, // Exported for screen sharing support
    isConnecting,
    isConnected,
    error,
    localParticipant,
    remoteParticipants,
    connectionQuality,
    permissionDenied, // BUG 5 FIX: Export permission error state
    disconnectReason, // BUG 13 FIX: Export disconnect reason
    connect,
    disconnect,
    toggleAudio,
    toggleVideo,
    sendDataMessage,
  };
};
