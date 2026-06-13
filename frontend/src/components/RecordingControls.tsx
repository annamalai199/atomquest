import React from 'react';
import { Circle, Square } from 'lucide-react';

interface RecordingControlsProps {
  isRecording: boolean;
  onStartRecording: () => void;
  onStopRecording: () => void;
  disabled?: boolean;
}

export const RecordingControls: React.FC<RecordingControlsProps> = ({
  isRecording,
  onStartRecording,
  onStopRecording,
  disabled = false,
}) => {
  return (
    <div className="flex items-center gap-3">
      {isRecording ? (
        <>
          <div className="flex items-center gap-2 text-red-600">
            <Circle className="w-3 h-3 fill-current animate-pulse" />
            <span className="text-sm font-medium">Recording</span>
          </div>
          <button
            onClick={onStopRecording}
            disabled={disabled}
            className="btn-danger flex items-center gap-2"
          >
            <Square className="w-4 h-4" />
            Stop Recording
          </button>
        </>
      ) : (
        <button
          onClick={onStartRecording}
          disabled={disabled}
          className="btn-primary flex items-center gap-2"
        >
          <Circle className="w-4 h-4" />
          Start Recording
        </button>
      )}
    </div>
  );
};
