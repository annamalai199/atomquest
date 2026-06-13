import { useEffect, useRef } from 'react';
import { Track } from 'livekit-client';
import { Mic, MicOff, Video, VideoOff, User, Monitor } from 'lucide-react';

interface VideoTileProps {
  videoTrack?: Track;
  audioTrack?: Track;
  screenTrack?: Track;
  participantName: string;
  isLocal?: boolean;
  isMuted?: boolean;
  isVideoOff?: boolean;
  isScreenShare?: boolean;
}

export const VideoTile: React.FC<VideoTileProps> = ({
  videoTrack,
  audioTrack,
  screenTrack,
  participantName,
  isLocal = false,
  isMuted = false,
  isVideoOff = false,
  isScreenShare = false,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const screenRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  // Video track — re-attach when track reference changes
  // ROUND 6 FIX: Must include isVideoOff in dependency array to re-run when camera toggles
  useEffect(() => {
    const videoElement = videoRef.current;
    // Early return if no track, no element, OR camera is off
    if (!videoTrack || !videoElement || isVideoOff) return;
    
    // Clear any existing stream
    if (videoElement.srcObject) {
      videoElement.srcObject = null;
    }
    
    // Attach new track
    videoTrack.attach(videoElement);
    
    // Cleanup function
    return () => {
      if (videoElement) {
        try {
          videoTrack.detach(videoElement);
        } catch (err) {
          console.warn('Error detaching video track:', err);
        }
      }
    };
  }, [videoTrack, isVideoOff]);

  // Screen share track — separate video element
  useEffect(() => {
    const el = screenRef.current;
    if (!screenTrack || !el) return;
    
    if (el.srcObject) {
      el.srcObject = null;
    }
    
    screenTrack.attach(el);
    
    return () => {
      if (el) {
        try {
          screenTrack.detach(el);
        } catch (err) {
          console.warn('Error detaching screen track:', err);
        }
      }
    };
  }, [screenTrack]);

  // Audio track — separate effect, never for local participant
  useEffect(() => {
    if (!audioTrack || !audioRef.current || isLocal) return;
    audioTrack.attach(audioRef.current);
    return () => {
      if (audioRef.current) audioTrack.detach(audioRef.current);
    };
  }, [audioTrack, isLocal]);

  // If this tile is rendering a screen share, show the screen video
  if (isScreenShare && screenTrack) {
    return (
      <div
        className="relative bg-gray-900 rounded-lg overflow-hidden shadow-lg"
        style={{ width: '100%', height: '100%' }}
      >
        <video
          ref={screenRef}
          className="w-full h-full object-contain bg-black"
          autoPlay
          playsInline
          muted
        />
        {/* Screen share label */}
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-3">
          <div className="flex items-center gap-2">
            <Monitor className="w-4 h-4 text-blue-400" />
            <span className="text-white font-medium text-sm">
              {participantName} (Screen)
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Normal camera tile
  return (
    <div className="relative bg-gray-900 rounded-lg overflow-hidden aspect-video shadow-lg" style={{ width: '100%', height: '100%' }}>
      {videoTrack && !isVideoOff ? (
        <video
          ref={videoRef}
          className="w-full h-full object-cover"
          autoPlay
          playsInline
          muted={isLocal}
          style={{ display: videoTrack ? 'block' : 'none' }}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-gray-800">
          <div className="flex flex-col items-center gap-3">
            <div className="w-20 h-20 rounded-full bg-primary-600 flex items-center justify-center">
              <User className="w-10 h-10 text-white" />
            </div>
            <p className="text-white font-medium">{participantName}</p>
            {isVideoOff && <p className="text-gray-400 text-xs">Camera off</p>}
          </div>
        </div>
      )}

      {/* Audio element — ALWAYS render for remote, never for local (would echo) */}
      {!isLocal && <audio ref={audioRef} autoPlay />}

      {/* Overlay */}
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-3">
        <div className="flex items-center justify-between">
          <span className="text-white font-medium text-sm">
            {participantName}{isLocal ? ' (You)' : ''}
          </span>
          <div className="flex items-center gap-2">
            {isMuted ? <MicOff className="w-4 h-4 text-red-400" /> : <Mic className="w-4 h-4 text-white" />}
            {isVideoOff ? <VideoOff className="w-4 h-4 text-red-400" /> : <Video className="w-4 h-4 text-white" />}
          </div>
        </div>
      </div>
    </div>
  );
};
