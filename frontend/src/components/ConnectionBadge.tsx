import React from 'react';
import { Wifi, WifiOff } from 'lucide-react';

export type ConnectionQuality = 'excellent' | 'good' | 'poor' | 'disconnected';

interface ConnectionBadgeProps {
  quality: ConnectionQuality;
  participantName?: string;
}

export const ConnectionBadge: React.FC<ConnectionBadgeProps> = ({
  quality,
  participantName,
}) => {
  const getQualityConfig = () => {
    switch (quality) {
      case 'excellent':
        return {
          color: 'bg-green-100 text-green-800 border-green-200',
          icon: <Wifi className="w-4 h-4" />,
          label: 'Excellent',
        };
      case 'good':
        return {
          color: 'bg-yellow-100 text-yellow-800 border-yellow-200',
          icon: <Wifi className="w-4 h-4" />,
          label: 'Good',
        };
      case 'poor':
        return {
          color: 'bg-red-100 text-red-800 border-red-200',
          icon: <Wifi className="w-4 h-4" />,
          label: 'Poor',
        };
      case 'disconnected':
        return {
          color: 'bg-gray-100 text-gray-800 border-gray-200',
          icon: <WifiOff className="w-4 h-4" />,
          label: 'Disconnected',
        };
    }
  };

  const config = getQualityConfig();

  return (
    <div
      className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium border ${config.color}`}
    >
      {config.icon}
      <span>
        {participantName ? `${participantName}: ` : ''}
        {config.label}
      </span>
    </div>
  );
};
