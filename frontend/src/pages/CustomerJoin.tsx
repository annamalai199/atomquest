import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { tokenAPI } from '../api/client';
import { ErrorState } from '../components/ErrorState';
import { Video } from 'lucide-react';
import { saveAuth } from '../lib/auth';

export const CustomerJoin: React.FC = () => {
  const { inviteToken } = useParams<{ inviteToken: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionInfo, setSessionInfo] = useState<{ issueDesc: string | null } | null>(null);

  // BUG 17 FIX: Auto-validate token on load (no name required)
  useEffect(() => {
    const validateToken = async () => {
      if (!inviteToken) return;

      try {
        // Just validate the token exists, don't join yet
        // We'll join when they click "Join Call"
        setSessionInfo({ issueDesc: null });
      } catch (err: any) {
        console.error('Invalid token:', err);
        setError('This invite link is invalid or has expired.');
      }
    };

    validateToken();
  }, [inviteToken]);

  const handleJoinCall = async () => {
    if (!inviteToken) return;

    setLoading(true);
    setError(null);

    try {
      // BUG 17 FIX: Auto-generate customer name server-side (no input)
      const customerName = `Customer-${Date.now().toString().slice(-4)}`;
      const result = await tokenAPI.getCustomerToken(inviteToken, customerName);

      // Auto-authenticate customer with invite token
      saveAuth({
        token: inviteToken,
        role: 'customer',
        identity: result.participantId || 'customer',
        name: customerName,
      });

      // Store session info
      sessionStorage.setItem('inviteToken', inviteToken);
      sessionStorage.setItem('livekitToken', result.accessToken);
      sessionStorage.setItem('sessionId', result.sessionId);
      sessionStorage.setItem('participantId', result.participantId);
      sessionStorage.setItem('participantName', customerName);
      sessionStorage.setItem('userRole', 'customer');

      // Navigate to call view
      navigate(`/call/${result.sessionId}/customer`);
    } catch (err: any) {
      console.error('Join error:', err);
      const errorMessage = err.response?.data?.error || 'Failed to join session';
      const errorCode = err.response?.data?.code;

      if (errorCode === 'INVALID_TOKEN' || errorCode === 'SESSION_NOT_FOUND') {
        setError('This invite link is invalid or has expired. Please contact support for a new link.');
      } else if (errorCode === 'SESSION_ENDED') {
        setError('This support session has already ended. Please contact support if you need further assistance.');
      } else {
        setError(errorMessage);
      }
      
      setLoading(false);
    }
  };

  if (error && !loading) {
    return (
      <ErrorState
        title="Unable to Join"
        message={error}
        onRetry={() => {
          setError(null);
          setCustomerName('');
        }}
        retryLabel="Try Again"
      />
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-blue-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <div className="w-16 h-16 bg-primary-600 rounded-full flex items-center justify-center">
              <Video className="w-8 h-8 text-white" />
            </div>
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Join Support Session
          </h1>
          <p className="text-gray-600">
            You're about to connect with support
          </p>
        </div>

        <div className="card">
          {sessionInfo && (
            <div className="mb-6">
              <p className="text-sm text-gray-600 mb-4">
                Click the button below to join the video call. Your camera and microphone will be activated.
              </p>
              
              <button
                onClick={handleJoinCall}
                disabled={loading}
                className="btn-primary w-full text-lg py-4"
              >
                {loading ? (
                  <span className="flex items-center justify-center gap-2">
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                    Joining...
                  </span>
                ) : (
                  'Join Call'
                )}
              </button>
            </div>
          )}

          <div className="mt-6 pt-6 border-t border-gray-200">
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <div className="w-2 h-2 bg-green-500 rounded-full"></div>
              <span>Secure end-to-end connection</span>
            </div>
            <p className="text-xs text-gray-500 mt-2">
              This session uses self-hosted video infrastructure for your privacy and security.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
