import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { sessionAPI } from '../api/client';
import { Video, CheckCircle } from 'lucide-react';
import { getName, logout } from '../lib/auth';

export const AgentDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [issueDesc, setIssueDesc] = useState('');
  const [agentName, setAgentName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Get agent name from auth
  useEffect(() => {
    const name = getName();
    if (name) {
      setAgentName(name);
    }
  }, []);

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const result = await sessionAPI.createSession(issueDesc || undefined, agentName || 'Agent');
      
      // Store session token for later use
      sessionStorage.setItem('authToken', result.sessionToken);
      sessionStorage.setItem('sessionId', result.session.id);
      sessionStorage.setItem('participantName', agentName || 'Agent');
      
      setInviteLink(result.inviteLink);
      setLoading(false);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create session');
      setLoading(false);
    }
  };

  const handleCopyLink = async () => {
    if (inviteLink) {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleJoinSession = () => {
    const sessionId = sessionStorage.getItem('sessionId');
    if (sessionId) {
      navigate(`/call/${sessionId}`);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full space-y-6">
        {/* Top Bar */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate('/admin')}
            className="text-sm text-blue-600 hover:text-blue-700 font-medium"
          >
            Admin Dashboard →
          </button>
          <button
            onClick={logout}
            className="text-sm px-3 py-1 border border-gray-300 rounded-lg hover:bg-gray-50 text-gray-700"
          >
            Logout
          </button>
        </div>

        {/* Brand Header */}
        <div className="text-center">
          <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-3">
            <Video className="w-6 h-6 text-blue-600" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Support Platform</h1>
          <p className="text-sm text-gray-600 mt-1">Create a new support session</p>
        </div>

        {!inviteLink ? (
          /* Form Card */
          <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">New Session</h2>
            
            <form onSubmit={handleCreateSession} className="space-y-4">
              {/* Your Name Input */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Your Name</label>
                <input
                  type="text"
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              {/* Issue Description Textarea */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Issue Description <span className="text-gray-400">(optional)</span>
                </label>
                <textarea
                  value={issueDesc}
                  onChange={(e) => setIssueDesc(e.target.value)}
                  placeholder="Briefly describe the support issue..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm min-h-[80px] focus:outline-none focus:ring-2 focus:ring-blue-500"
                  rows={3}
                />
              </div>

              {/* Error */}
              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm">
                  {error}
                </div>
              )}

              {/* Create Button with Icon */}
              <button
                type="submit"
                disabled={loading || !agentName}
                className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2 font-medium"
              >
                <Video className="w-4 h-4" />
                {loading ? 'Creating...' : 'Create Session'}
              </button>
            </form>
          </div>
        ) : (
          /* Success State */
          <div className="space-y-4">
            <div className="text-center">
              <CheckCircle className="w-12 h-12 text-green-600 mx-auto mb-3" />
              <h2 className="text-xl font-bold text-gray-900">Session Created!</h2>
            </div>

            {/* Invite Link Card */}
            <div className="bg-white border border-gray-200 rounded-2xl p-4 space-y-3">
              <label className="block text-sm font-medium text-gray-700">Customer Invite Link</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={inviteLink}
                  readOnly
                  className="flex-1 px-3 py-2 bg-gray-50 border border-gray-300 rounded-lg text-xs font-mono focus:outline-none"
                />
                <button
                  onClick={handleCopyLink}
                  className={`px-4 py-2 rounded-lg text-sm font-medium ${
                    copied ? 'bg-green-600 text-white' : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  {copied ? 'Copied!' : 'Copy'}
                </button>
              </div>

              {/* Blue Info Box */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <p className="text-xs font-medium text-blue-900 mb-1">How to share:</p>
                <ul className="text-xs text-blue-800 space-y-0.5 pl-3">
                  <li>• Send via email, SMS, or chat</li>
                  <li>• Customer clicks link and enters their name</li>
                  <li>• They join automatically - no login needed</li>
                </ul>
              </div>

              {/* Amber Warning Box */}
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                <p className="text-xs font-medium text-amber-900 mb-1">⚠️ Important:</p>
                <p className="text-xs text-amber-800">
                  A new, unique link is generated every time you create a session — old links won't work for new sessions.
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2">
              <button
                onClick={handleJoinSession}
                className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 font-medium"
              >
                Join Call Now
              </button>
              <button
                onClick={() => {
                  setInviteLink(null);
                  setIssueDesc('');
                  setError(null);
                }}
                className="w-full bg-white border border-gray-300 text-gray-700 py-2 rounded-lg hover:bg-gray-50 font-medium"
              >
                Create Another Session
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
