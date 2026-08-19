import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import TicketCreate from './pages/TicketCreate';
import TicketList from './pages/TicketList';
import TicketDetail from './pages/TicketDetail';
import UserManagement from './pages/UserManagement';
import { getStoredToken, getStoredUser } from './lib/api';

import './bootstrap';

function ProtectedRoute({ children, allowedRoles }: { children: React.ReactNode, allowedRoles?: string[] }) {
    // La connexion peut être isolée par onglet (sessionStorage) ou persistante.
    const token = getStoredToken();
    const user = getStoredUser();
    
    if (!token || !user) {
        return <Navigate to="/login" replace />;
    }

    if (allowedRoles) {
        const roles = user.roles || [];
        const hasAccess = roles.some((r: string) => allowedRoles.includes(r));
        if (!hasAccess) {
            return <Navigate to="/dashboard" replace />;
        }
    }

    return <Layout>{children}</Layout>;
}

export default function App() {
    return (
        <BrowserRouter>
            <Routes>
                {/* Public Route */}
                <Route path="/login" element={<Login />} />

                {/* Protected Routes */}
                <Route 
                    path="/dashboard" 
                    element={
                        <ProtectedRoute>
                            <Dashboard />
                        </ProtectedRoute>
                    } 
                />
                
                <Route 
                    path="/tickets" 
                    element={
                        <ProtectedRoute>
                            <TicketList />
                        </ProtectedRoute>
                    } 
                />

                <Route 
                    path="/tickets/create" 
                    element={
                        <ProtectedRoute allowedRoles={['ADS']}>
                            <TicketCreate />
                        </ProtectedRoute>
                    } 
                />

                <Route 
                    path="/tickets/:id" 
                    element={
                        <ProtectedRoute>
                            <TicketDetail />
                        </ProtectedRoute>
                    } 
                />

                <Route 
                    path="/users" 
                    element={
                        <ProtectedRoute allowedRoles={['Administrateur']}>
                            <UserManagement />
                        </ProtectedRoute>
                    } 
                />

                {/* Fallback */}
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
        </BrowserRouter>
    );
}

const rootEl = document.getElementById('root');
if (rootEl) {
    createRoot(rootEl).render(<App />);
}
