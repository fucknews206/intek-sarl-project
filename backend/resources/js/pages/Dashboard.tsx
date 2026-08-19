import React from 'react';
import ADSDashboard from './dashboards/ADSDashboard';
import ChefDashboard from './dashboards/ChefDashboard';
import TechnicianDashboard from './dashboards/TechnicianDashboard';
import AdminDashboard from './dashboards/AdminDashboard';

export default function Dashboard() {
    const userRaw = localStorage.getItem('intek_user') || sessionStorage.getItem('intek_user');
    const user = userRaw ? JSON.parse(userRaw) : null;
    const roles: string[] = user?.roles || [];

    if (roles.includes('Chef de Service')) {
        return <ChefDashboard />;
    }

    if (roles.includes('Technicien')) {
        return <TechnicianDashboard />;
    }

    if (roles.includes('Administrateur')) {
        return <AdminDashboard />;
    }

    // Default to ADS Dashboard (or for ADS role)
    return <ADSDashboard />;
}
