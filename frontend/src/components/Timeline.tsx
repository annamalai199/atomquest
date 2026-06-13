import React from 'react';
import { Clock, UserPlus, UserMinus, Video, Circle, Square, XCircle } from 'lucide-react';

export interface TimelineEvent {
  id: string;
  type: string;
  detail: string | null;
  occurredAt: string;
}

interface TimelineProps {
  events: TimelineEvent[];
}

export const Timeline: React.FC<TimelineProps> = ({ events }) => {
  const getEventIcon = (type: string) => {
    switch (type) {
      case 'joined':
        return <UserPlus className="w-5 h-5 text-green-600" />;
      case 'left':
        return <UserMinus className="w-5 h-5 text-red-600" />;
      case 'reconnected':
        return <UserPlus className="w-5 h-5 text-blue-600" />;
      case 'recording_started':
        return <Circle className="w-5 h-5 text-red-600" />;
      case 'recording_stopped':
        return <Square className="w-5 h-5 text-gray-600" />;
      case 'ended':
        return <XCircle className="w-5 h-5 text-gray-600" />;
      default:
        return <Clock className="w-5 h-5 text-gray-600" />;
    }
  };

  return (
    <div className="space-y-4">
      {events.map((event, index) => (
        <div key={event.id} className="flex gap-4">
          <div className="flex flex-col items-center">
            <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center">
              {getEventIcon(event.type)}
            </div>
            {index < events.length - 1 && (
              <div className="w-0.5 h-full bg-gray-200 mt-2" />
            )}
          </div>
          <div className="flex-1 pb-8">
            <p className="font-medium text-gray-900">{event.detail || event.type}</p>
            <p className="text-sm text-gray-500">
              {new Date(event.occurredAt).toLocaleString()}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
};
