import axios from 'axios';

const api = axios.create({
    baseURL: '/api',
    headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
    },
});

// Helper to retrieve token from sessionStorage (isolated tab session) or fallback to localStorage
export function getStoredToken(): string | null {
    return sessionStorage.getItem('intek_token') || localStorage.getItem('intek_token');
}

export function getStoredUser(): any | null {
    const raw = sessionStorage.getItem('intek_user') || localStorage.getItem('intek_user');
    return raw ? JSON.parse(raw) : null;
}

export function setStoredAuth(token: string, user: any, persistent: boolean = false) {
    // Session isolée pour cet onglet (évite le conflit entre 2 comptes dans le même navigateur)
    sessionStorage.setItem('intek_token', token);
    sessionStorage.setItem('intek_user', JSON.stringify(user));

    if (persistent) {
        localStorage.setItem('intek_token', token);
        localStorage.setItem('intek_user', JSON.stringify(user));
    }
}

export function clearStoredAuth() {
    sessionStorage.removeItem('intek_token');
    sessionStorage.removeItem('intek_user');
    localStorage.removeItem('intek_token');
    localStorage.removeItem('intek_user');
}

// Request interceptor
api.interceptors.request.use((config) => {
    const token = getStoredToken();
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
}, (error) => {
    return Promise.reject(error);
});

// Response interceptor
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response && error.response.status === 401) {
            clearStoredAuth();
            if (window.location.pathname !== '/login') {
                window.location.href = '/login';
            }
        }
        return Promise.reject(error);
    }
);

export default api;
