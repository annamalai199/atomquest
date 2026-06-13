import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { sessionAPI } from '../api/client';
import { CheckCircle, Clock, User } from 'lucide-react';

interface ReceiptData {
  session: {
    id: string;
    issueDesc: string | null;
    status: string;
    createdAt: string;
    endedAt: string | null;
    duration: number;
  };
  agent: { name: string } | null;
  customer: { name: string } | null;
  messages: Array<{
    id: string;
    text: string;
    sentAt: string;
  }>;
}

/**
 * HIGH BUG 7 & 9 FIX: Customer-only receipt view
 */
export const CustomerReceipt: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  
  // BUG 13 & 23 FIX: Check if ended by agent or left voluntarily
  const endedByAgent = (location.state as any)?.endedByAgent;
  const leftVoluntarily = (location.state as any)?.leftVoluntarily;

  useEffect(() => {
    const fetchReceipt = async () => {
      if (!sessionId) return;

      try {
        const response = await fetch(`http://localhost:3001/api/sessions/${sessionId}/receipt`);
        if (!response.ok) {
          throw new Error('Failed to load session receipt');
        }
        const data = await response.json();
        setReceipt(data);
      } catch (err: any) {
        setError(err.message || 'Failed to load session receipt');
      } finally {
        setLoading(false);
      }
    };

    fetchReceipt();
  }, [sessionId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading session details...</p>
        </div>
      </div>
    );
  }

  if (error || !receipt) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="card max-w-md text-center">
          <h2 className="text-2xl font-bold text-red-600 mb-4">Error</h2>
          <p className="text-gray-600 mb-6">{error || 'Session not found'}</p>
        </div>
      </div>
    );
  }

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    if (mins < 1) return '< 1 minute';
    if (mins === 1) return '1 minute';
    return `${mins} minutes`;
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-2xl mx-auto">
        {/* Success Header */}
        <div className="text-center mb-8">
          <CheckCircle className="w-16 h-16 text-green-600 mx-auto mb-4" />
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            {leftVoluntarily ? 'You Left the Session' : endedByAgent ? 'Session Ended' : 'Session Complete'}
          </h1>
          <p className="text-gray-600">
            {leftVoluntarily
              ? 'You have left the session. The support agent may still be available — if you need further help, please request a new session.'
              : endedByAgent 
                ? 'This support session has ended. Thank you for contacting us.'
                : 'Thank you for using our support service'}
          </p>
        </div>

        {/* Session Details */}
        <div className="card mb-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Session Details</h2>
          
          {receipt.session.issueDesc && (
            <div className="mb-4 p-3 bg-gray-50 rounded-lg">
              <p className="text-gray-700">{receipt.session.issueDesc}</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-gray-400 mt-0.5" />
              <div>
                <p className="text-sm text-gray-600">Date</p>
                <p className="font-medium text-gray-900">
                  {new Date(receipt.session.createdAt).toLocaleDateString()}
                </p>
                <p className="text-sm text-gray-600">
                  {new Date(receipt.session.createdAt).toLocaleTimeString()}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-gray-400 mt-0.5" />
              <div>
                <p className="text-sm text-gray-600">Duration</p>
                <p className="font-medium text-gray-900">
                  {formatDuration(receipt.session.duration)}
                </p>
              </div>
            </div>

            {receipt.agent && (
              <div className="flex items-start gap-3">
                <User className="w-5 h-5 text-gray-400 mt-0.5" />
                <div>
                  <p className="text-sm text-gray-600">Support Agent</p>
                  <p className="font-medium text-gray-900">{receipt.agent.name}</p>
                </div>
              </div>
            )}

            <div className="flex items-start gap-3">
              <User className="w-5 h-5 text-gray-400 mt-0.5" />
              <div>
                <p className="text-sm text-gray-600">Session ID</p>
                <p className="font-mono text-sm text-gray-900">
                  {receipt.session.id.slice(0, 8)}...
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Your Messages */}
        {receipt.messages.length > 0 && (
          <div className="card mb-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Your Messages</h2>
            <div className="space-y-3">
              {receipt.messages.map((message) => (
                <div key={message.id} className="p-3 bg-gray-50 rounded-lg">
                  <p className="text-gray-700">{message.text}</p>
                  <p className="text-xs text-gray-500 mt-1">
                    {new Date(message.sentAt).toLocaleTimeString()}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer Message */}
        <div className="text-center text-gray-600">
          <p>If you need further assistance, please contact support.</p>
          <p className="text-sm mt-2">Reference ID: {receipt.session.id.slice(0, 12)}</p>
        </div>
      </div>
    </div>
  );
};
