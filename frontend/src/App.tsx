import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AgentDashboard } from './pages/AgentDashboard';
import { CustomerJoin } from './pages/CustomerJoin';
import { AgentCallView } from './pages/AgentCallView';
import { CustomerCallView } from './pages/CustomerCallView';
import { SessionSummary } from './pages/SessionSummary';
import { AdminDashboard } from './pages/AdminDashboard';
import { CustomerReceipt } from './pages/CustomerReceipt';
import LoginPage from './pages/LoginPage';
import ProtectedRoute from './components/ProtectedRoute';
import { isLoggedIn, getRole } from './lib/auth';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Login route */}
        <Route path="/login" element={<LoginPage />} />

        {/* Root redirect based on login status and role */}
        <Route
          path="/"
          element={
            isLoggedIn() ? (
              getRole() === 'agent' ? (
                <Navigate to="/dashboard" replace />
              ) : (
                // Customer logged in but needs invite link - show message
                <div style={{ 
                  minHeight: '100vh', 
                  background: '#0d1117', 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center',
                  color: 'white',
                  textAlign: 'center',
                  padding: '20px'
                }}>
                  <div>
                    <h1 style={{ fontSize: '24px', marginBottom: '16px' }}>👋 Welcome!</h1>
                    <p style={{ marginBottom: '16px' }}>You're logged in as a customer.</p>
                    <p style={{ color: '#888', fontSize: '14px' }}>
                      Customers join calls via invite links from agents.<br/>
                      Please contact your support agent for an invite link.
                    </p>
                    <button 
                      onClick={() => window.location.href = '/login'}
                      style={{
                        marginTop: '24px',
                        padding: '10px 20px',
                        background: '#1976d2',
                        color: 'white',
                        border: 'none',
                        borderRadius: '8px',
                        cursor: 'pointer'
                      }}
                    >
                      Back to Login
                    </button>
                  </div>
                </div>
              )
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />

        {/* Agent Dashboard - Create Session */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute requiredRole="agent">
              <AgentDashboard />
            </ProtectedRoute>
          }
        />

        {/* Agent routes - protected, agent only */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute requiredRole="agent">
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/call/:sessionId"
          element={
            <ProtectedRoute>
              <AgentCallView />
            </ProtectedRoute>
          }
        />
        <Route
          path="/session/:sessionId/summary"
          element={
            <ProtectedRoute requiredRole="agent">
              <SessionSummary />
            </ProtectedRoute>
          }
        />

        {/* Customer routes - public with invite token */}
        <Route path="/join/:inviteToken" element={<CustomerJoin />} />
        <Route path="/call/:sessionId/customer" element={<CustomerCallView />} />
        <Route path="/receipt/:sessionId" element={<CustomerReceipt />} />

        {/* Catch-all redirect to login */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
