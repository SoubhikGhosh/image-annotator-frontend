import React, { useState, useEffect, useRef, useCallback, useContext, createContext } from 'react';

// Configuration for the backend API URL.
const API_URL = 'http://localhost:8000';

// ==========================================================================
// 1. API CLIENT & AUTHENTICATION
// ==========================================================================

/**
 * A centralized API client to handle requests.
 * It automatically adds the Authorization header with the JWT token.
 * It also handles 401 Unauthorized errors by logging the user out.
 */
const apiClient = {
    async request(endpoint, options = {}) {
        const token = localStorage.getItem('authToken');
        const headers = {
            'Content-Type': 'application/json',
            ...options.headers,
        };

        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        // For FormData, let the browser set the Content-Type header
        if (options.body instanceof FormData) {
            delete headers['Content-Type'];
        }

        const response = await fetch(`${API_URL}${endpoint}`, { ...options, headers });

        if (response.status === 401) {
            localStorage.removeItem('authToken');
            window.location.reload(); // Force a reload to the login page
            throw new Error('Unauthorized');
        }
        return response;
    }
};

/**
 * React Context for managing authentication state globally.
 */
const AuthContext = createContext(null);

function AuthProvider({ children }) {
    const [token, setToken] = useState(() => localStorage.getItem('authToken'));

    const login = (newToken) => {
        localStorage.setItem('authToken', newToken);
        setToken(newToken);
    };

    const logout = () => {
        localStorage.removeItem('authToken');
        setToken(null);
    };

    const value = { token, login, logout };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function useAuth() {
    return useContext(AuthContext);
}

// ==========================================================================
// 2. CORE APP STRUCTURE & ROUTING
// ==========================================================================

/**
 * The main wrapper that provides the AuthContext to the entire application.
 */
export default function AppWrapper() {
    return (
        <AuthProvider>
            <App />
        </AuthProvider>
    );
}

/**
 * This component acts as a router, rendering the LoginPage or the MainApp
 * based on the user's authentication status.
 */
function App() {
    const { token } = useAuth();
    const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');

    useEffect(() => {
        document.body.className = '';
        document.body.classList.add(`${theme}-theme`);
        localStorage.setItem('theme', theme);
    }, [theme]);


    if (!token) {
        return <LoginPage toggleTheme={() => setTheme(p => p === 'light' ? 'dark' : 'light')} theme={theme} />;
    }
    return <MainApp toggleTheme={() => setTheme(p => p === 'light' ? 'dark' : 'light')} theme={theme} />;
}

/**
 * The main application component, shown only to authenticated users.
 */
function MainApp({ theme, toggleTheme }) {
    const [page, setPage] = useState('dashboard');
    const [currentTask, setCurrentTask] = useState(null);
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const { logout } = useAuth();

    const navigateTo = (targetPage, task = null) => {
        setPage(targetPage);
        setCurrentTask(task);
        setIsMenuOpen(false); // Close menu on navigation
    };

    return (
        <div className="app">
            <header className="header">
                <div className="header-content">
                    <div className="header-logo" onClick={() => navigateTo('dashboard')}>
                        <img src="/assets/images/ankan.png" alt="Logo" className="logo-img" />
                    </div>
                    <button className="hamburger-menu" onClick={() => setIsMenuOpen(!isMenuOpen)} aria-label="Toggle navigation">
                        <span></span><span></span><span></span>
                    </button>
                    <div className={`nav-container ${isMenuOpen ? 'open' : ''}`}>
                        <nav className="nav">
                            <button onClick={() => navigateTo('dashboard')} className={`nav-link ${page === 'dashboard' ? 'active' : ''}`}>Dashboard</button>
                            <button onClick={() => navigateTo('taskList')} className={`nav-link ${page === 'taskList' ? 'active' : ''}`}>Tasks</button>
                            <button onClick={logout} className="nav-link">Logout</button>
                        </nav>
                        <button onClick={toggleTheme} className="theme-toggle" aria-label="Toggle theme">
                            {theme === 'light' ? '🌙' : '☀️'}
                        </button>
                    </div>
                </div>
            </header>
            <main className="main-content">
                {page === 'dashboard' && <DashboardPage onStartLabeling={(task) => navigateTo('labeling', task)} />}
                {page === 'taskList' && <TaskListPage onStartLabeling={(task) => navigateTo('labeling', task)} />}
                {page === 'labeling' && currentTask && <LabelingWorkspace task={currentTask} onBack={() => navigateTo('taskList')} />}
            </main>
        </div>
    );
}

// ==========================================================================
// 3. AUTHENTICATION PAGE
// ==========================================================================

function LoginPage({ theme, toggleTheme }) {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { login } = useAuth();
    const [isRegistering, setIsRegistering] = useState(false);

    const handleLogin = async (user, pass) => {
        const formData = new URLSearchParams();
        formData.append('username', user);
        formData.append('password', pass);

        const response = await fetch(`${API_URL}/api/token`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: formData,
        });

        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.detail || 'Login failed.');
        }

        const data = await response.json();
        login(data.access_token);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!username || !password) {
            setError('Username and password are required.');
            return;
        }
        setIsLoading(true);
        setError('');

        try {
            if (isRegistering) {
                const response = await fetch(`${API_URL}/api/users/register`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, password }),
                });
                if (!response.ok) {
                    const errData = await response.json();
                    throw new Error(errData.detail || 'Registration failed.');
                }
                // Automatically login after successful registration
                await handleLogin(username, password);
            } else {
                await handleLogin(username, password);
            }
        } catch (err) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="auth-container">
            <div className="auth-form">
                <button onClick={toggleTheme} className="theme-toggle" aria-label="Toggle theme" style={{ position: 'absolute', top: '1rem', right: '1rem' }}>
                    {theme === 'light' ? '🌙' : '☀️'}
                </button>
                <img src="/assets/images/ankan.png" alt="Logo" className="auth-logo" />
                <h2 className="modal-title">{isRegistering ? 'Create Account' : 'Welcome Back'}</h2>
                <form onSubmit={handleSubmit}>
                    <div className="modal-section">
                        <label className="modal-label">Username</label>
                        <input type="text" className="text-input" value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus />
                    </div>
                    <div className="modal-section">
                        <label className="modal-label">Password</label>
                        <input type="password" className="text-input" value={password} onChange={(e) => setPassword(e.target.value)} required />
                    </div>
                    {error && <p className="modal-error" style={{ marginBottom: '1rem' }}>{error}</p>}
                    <div className="modal-actions" style={{ flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
                        <button type="submit" className="btn btn--primary" disabled={isLoading} style={{ width: '100%' }}>
                            {isLoading ? 'Processing...' : isRegistering ? 'Register' : 'Login'}
                        </button>
                        <button type="button" className="btn-link" onClick={() => { setIsRegistering(!isRegistering); setError(''); }}>
                            {isRegistering ? 'Already have an account? Login' : "Don't have an account? Register"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

// ==========================================================================
// 4. UTILITY & GENERIC COMPONENTS
// ==========================================================================

function Spinner() {
    return <div className="spinner"></div>;
}

function SkeletonCard() {
    return <div className="skeleton skeleton-card"></div>;
}

function StatCard({ title, value }) {
    return (
        <div className="stat-card">
            <h3 className="stat-card__title">{title}</h3>
            <p className="stat-card__value">{value}</p>
        </div>
    );
}

function ChartCard({ title, children }) {
    return (
        <div className="chart-card">
            <h3 className="chart-card__title">{title}</h3>
            <div className="chart-card__content">{children}</div>
        </div>
    );
}

// ==========================================================================
// 5. MODALS & PAGE COMPONENTS (Corrected with apiClient)
// ==========================================================================

function ProcessTaskModal({ task, onClose }) {
    const [labels, setLabels] = useState([]);
    const [selectedLabelIds, setSelectedLabelIds] = useState(new Set());
    const [action, setAction] = useState('blacken');
    const [blurRadius, setBlurRadius] = useState(15);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        const fetchLabels = async () => {
            try {
                const response = await apiClient.request('/api/labels');
                if (!response.ok) throw new Error('Could not fetch labels.');
                setLabels(await response.json());
            } catch (err) {
                setError(err.message);
            }
        };
        fetchLabels();
    }, []);

    const handleLabelToggle = (labelId) => {
        const newSet = new Set(selectedLabelIds);
        newSet.has(labelId) ? newSet.delete(labelId) : newSet.add(labelId);
        setSelectedLabelIds(newSet);
    };

    const handleDownload = async () => {
        if (selectedLabelIds.size === 0) {
            alert('Please select at least one label.');
            return;
        }
        setIsLoading(true);
        setError('');
        try {
            const payload = { action, label_ids: Array.from(selectedLabelIds), blur_radius: parseInt(blurRadius, 10) };
            const response = await apiClient.request(`/api/tasks/${task.id}/process`, {
                method: 'POST',
                body: JSON.stringify(payload),
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.detail || `Failed to process ${action}.`);
            }

            const disposition = response.headers.get('content-disposition');
            let filename = `task_${task.id}_${action}.zip`;
            if (disposition) {
                const matches = /filename="([^"]+)"/.exec(disposition);
                if (matches?.[1]) filename = matches[1];
            }

            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
            onClose();
        } catch (err) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="modal-backdrop">
            <div className="modal-content">
                <h3 className="modal-title">Process Task: {task.name}</h3>
                <div className="modal-section">
                    <label className="modal-label">1. Select Action</label>
                    <div className="radio-group">
                        <label className="radio-label">
                            <input type="radio" name="action" value="blacken" checked={action === 'blacken'} onChange={(e) => setAction(e.target.value)} />
                            <span className="radio-custom"></span> Blacken Boxes
                        </label>
                        <label className="radio-label">
                            <input type="radio" name="action" value="blur" checked={action === 'blur'} onChange={(e) => setAction(e.target.value)} />
                            <span className="radio-custom"></span> Blur Boxes
                        </label>
                        <label className="radio-label">
                            <input type="radio" name="action" value="crop" checked={action === 'crop'} onChange={(e) => setAction(e.target.value)} />
                            <span className="radio-custom"></span> Crop Boxes
                        </label>
                    </div>
                    {action === 'blur' && (
                        <div className="slider-container">
                            <label htmlFor="blurRange" className="slider-label">Blur Amount: {blurRadius}</label>
                            <input id="blurRange" type="range" min="1" max="50" value={blurRadius} onChange={(e) => setBlurRadius(e.target.value)} className="slider" />
                        </div>
                    )}
                </div>
                <div className="modal-section">
                    <label className="modal-label">2. Select Labels to Process</label>
                    <div className="checkbox-group">
                        {labels.length > 0 ? labels.map(label => (
                            <label key={label.id} className="checkbox-label">
                                <input type="checkbox" checked={selectedLabelIds.has(label.id)} onChange={() => handleLabelToggle(label.id)} />
                                <span className="checkbox-custom"></span> {label.name}
                            </label>
                        )) : <p>Loading labels...</p>}
                    </div>
                </div>
                {error && <p className="modal-error">{error}</p>}
                <div className="modal-actions">
                    <button onClick={onClose} className="btn btn--secondary" disabled={isLoading}>Cancel</button>
                    <button onClick={handleDownload} className="btn btn--primary" disabled={isLoading || selectedLabelIds.size === 0}>
                        {isLoading ? 'Processing...' : 'Download ZIP'}
                    </button>
                </div>
            </div>
        </div>
    );
}

function DashboardPage({ onStartLabeling }) {
    const [stats, setStats] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        apiClient.request('/api/dashboard-summary')
            .then(res => {
                if (!res.ok) throw new Error('Failed to fetch dashboard summary.');
                return res.json();
            })
            .then(data => setStats(data))
            .catch((err) => setError(err.message))
            .finally(() => setIsLoading(false));
    }, []);

    if (isLoading) {
        return (
            <div className="dashboard-container">
                <div className="stat-grid">
                    <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
                </div>
                <div className="charts-grid">
                    <SkeletonCard /><SkeletonCard /><SkeletonCard />
                </div>
            </div>
        );
    }

    if (error) {
        return <div className="error-text">{error}</div>;
    }

    if (!stats) {
        return null;
    }

    return (
        <div className="dashboard-container">
            <div className="stat-grid">
                <StatCard title="Total Tasks" value={stats.total_tasks} />
                <StatCard title="Total Images" value={stats.total_images} />
                <StatCard title="Total Annotations" value={stats.total_annotations} />
                <StatCard title="Total Labels" value={stats.total_labels} />
            </div>
            <div className="charts-grid">
                <ChartCard title="Task Status">
                    <DonutChart data={stats.task_status_counts} />
                </ChartCard>
                <ChartCard title="Top 5 Labels">
                    <BarChart data={stats.top_labels} />
                </ChartCard>
                <ChartCard title="Recent Tasks">
                    <RecentTasksList tasks={stats.recent_tasks} onStartLabeling={onStartLabeling} />
                </ChartCard>
            </div>
        </div>
    );
}

function TaskListPage({ onStartLabeling }) {
    const [tasks, setTasks] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    const [processingTask, setProcessingTask] = useState(null);

    const fetchTasks = useCallback(async () => {
        setIsLoading(true);
        try {
            const response = await apiClient.request(`/api/tasks`);
            if (!response.ok) throw new Error('Failed to fetch tasks');
            setTasks(await response.json());
        } catch (err) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchTasks();
        const interval = setInterval(fetchTasks, 5000);
        return () => clearInterval(interval);
    }, [fetchTasks]);

    const handleDelete = async (taskId) => {
        if (!window.confirm("Are you sure you want to delete this task and all its data? This cannot be undone.")) return;
        try {
            const response = await apiClient.request(`/api/tasks/${taskId}`, { method: 'DELETE' });
            if (!response.ok) throw new Error((await response.json()).detail || 'Failed to delete task.');
            fetchTasks();
        } catch (error) {
            alert(`Could not delete task: ${error.message}`);
        }
    };

    const handleExport = async (taskId, format) => {
        const endpoint = format === 'yolo' ? `/api/tasks/${taskId}/export-yolo` : `/api/tasks/${taskId}/export`;
        try {
            const response = await apiClient.request(endpoint);
            if (!response.ok) throw new Error((await response.json()).detail || 'Failed to download file.');
            const disposition = response.headers.get('content-disposition');
            let filename = `export.zip`;
            if (disposition?.includes('attachment')) {
                const matches = /filename="([^"]+)"/.exec(disposition);
                if (matches?.[1]) filename = matches[1];
            }
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        } catch (error) {
            alert(`Could not export: ${error.message}`);
        }
    };

    return (
        <>
            {processingTask && <ProcessTaskModal task={processingTask} onClose={() => setProcessingTask(null)} />}
            <div className="task-list-container">
                <h2 className="page-title">Tasks</h2>
                <UploadTask onTaskUploaded={fetchTasks} />
                <div className="task-list">
                    {isLoading && tasks.length === 0 ? <Spinner /> : error ? <div className="error-text">Error: {error}</div> :
                        tasks.map(task => (
                            <div key={task.id} className="task-item">
                                <div className="task-item__info">
                                    <strong>{task.name}</strong>
                                    <span className={`status-badge status--${task.status}`}>
                                        {task.status.replace(/_/g, ' ')}
                                    </span>
                                </div>
                                {(task.status === 'in_progress' || task.status === 'completed') && task.total_images > 0 && (
                                    <div className="task-item__details">
                                        <div className="progress-bar__container">
                                            <div className="progress-bar__fill" style={{ width: `${(task.labeled_images / task.total_images) * 100}%` }}></div>
                                        </div>
                                        <div className="details-text">
                                            <span>{task.labeled_images} / {task.total_images} images</span>
                                            <div className="label-summary">
                                                {task.annotation_summary.length > 0 ? (
                                                    task.annotation_summary.map(summary => (
                                                        <span key={summary.label_name} className="label-chip">
                                                            {summary.label_name}: {summary.count}
                                                        </span>
                                                    ))
                                                ) : (
                                                    <span>No annotations yet.</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                )}
                                <div className="task-item__actions">
                                    <button className="btn btn--primary" onClick={() => onStartLabeling(task)}>{task.status === 'completed' ? 'View' : 'Label'}</button>
                                    <button className="btn btn--secondary" onClick={() => setProcessingTask(task)}>Process & Download</button>
                                    <button className="btn btn--secondary" onClick={() => handleExport(task.id, 'excel')}>Export to Excel</button>
                                    <button className="btn btn--secondary" onClick={() => handleExport(task.id, 'yolo')}>Export to YOLO</button>
                                    <button className="btn btn--danger" onClick={() => handleDelete(task.id)}>Delete</button>
                                </div>
                            </div>
                        ))}
                </div>
            </div>
        </>
    );
}

function UploadTask({ onTaskUploaded }) {
    const [file, setFile] = useState(null);
    const [isUploading, setIsUploading] = useState(false);
    const fileInputRef = useRef(null);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!file) return;

        setIsUploading(true);
        const formData = new FormData();
        formData.append("file", file);

        try {
            const res = await apiClient.request(`/api/tasks/upload`, {
                method: 'POST',
                body: formData
            });
            if (!res.ok) throw new Error((await res.json()).detail || 'Upload failed');
            onTaskUploaded();
            setFile(null);
            if (fileInputRef.current) fileInputRef.current.value = '';
        } catch (err) {
            alert(`Error: ${err.message}`);
        } finally {
            setIsUploading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="upload-form">
            <input type="file" accept=".zip" onChange={(e) => setFile(e.target.files[0])} disabled={isUploading} ref={fileInputRef} style={{ display: 'none' }} />
            <button type="button" className="btn btn--secondary" onClick={() => fileInputRef.current?.click()} disabled={isUploading}>Choose File</button>
            {file && <span className="file-name" title={file.name}>{file.name}</span>}
            <button type="submit" disabled={isUploading || !file} className="btn btn--primary">{isUploading ? "Uploading..." : "Upload Task"}</button>
        </form>
    );
}

// ==========================================================================
// 6. DASHBOARD & CHART COMPONENTS
// ==========================================================================

function DonutChart({ data }) {
    const statusColors = { processing: '#f39c12', ready: '#3498db', in_progress: '#8e44ad', completed: '#27ae60', failed: '#c0392b' };
    const total = Object.values(data).reduce((s, v) => s + v, 0);
    if (total === 0) return <p className="no-data">No data.</p>;
    let cumulative = 0;
    const gradients = Object.entries(data).map(([key, value]) => {
        const p = (value / total) * 100,
            c = statusColors[key] || '#7f8c8d',
            s = cumulative;
        cumulative += p;
        return `${c} ${s}% ${cumulative}%`;
    });
    return (
        <div className="donut-chart-container">
            <div className="donut-chart" style={{ background: `conic-gradient(${gradients.join(', ')})` }}>
                <div className="donut-chart__inner-circle"></div>
            </div>
            <div className="legend">
                {Object.entries(data).map(([key, value]) => (
                    <div key={key} className="legend-item">
                        <span className="legend-color-box" style={{ backgroundColor: statusColors[key] || '#7f8c8d' }}></span>
                        <span>{key.replace(/_/g, ' ')} ({value})</span>
                    </div>
                ))}
            </div>
        </div>
    );
}

function BarChart({ data }) {
    if (!data || data.length === 0) return <p className="no-data">No annotations.</p>;
    const max = Math.max(...data.map(i => i.count), 0);
    return (
        <div className="bar-chart-container">
            {data.map((item, i) => (
                <div key={i} className="bar-row">
                    <span className="bar-row__label" title={item.name}>{item.name}</span>
                    <div className="bar-row__wrapper">
                        <div className="bar-row__bar" style={{ width: `${(item.count / max) * 100}%` }}></div>
                    </div>
                    <span className="bar-row__value">{item.count}</span>
                </div>
            ))}
        </div>
    );
}

function RecentTasksList({ tasks, onStartLabeling }) {
    if (!tasks || tasks.length === 0) return <p className="no-data">No tasks created.</p>;
    return (
        <div className="recent-tasks-container">
            {tasks.map(task => (
                <div key={task.id} className="recent-task-item">
                    <div className="recent-task-item__info">
                        <span className="recent-task-item__name">{task.name}</span>
                        <span className={`status-badge status--${task.status}`}>{task.status.replace(/_/g, ' ')}</span>
                    </div>
                    <button className="btn btn--secondary btn--small" onClick={() => onStartLabeling(task)}>View</button>
                </div>
            ))}
        </div>
    );
}

// ==========================================================================
// 7. LABELING WORKSPACE COMPONENTS
// ==========================================================================

function LabelingWorkspace({ task, onBack }) {
    const [images, setImages] = useState([]);
    const [labels, setLabels] = useState([]);
    const [selectedImage, setSelectedImage] = useState(null);
    const [annotations, setAnnotations] = useState({});
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    const fetchData = useCallback(async () => {
        try {
            const [imgRes, lblRes, annRes] = await Promise.all([
                apiClient.request(`/api/tasks/${task.id}/images`),
                apiClient.request(`/api/labels`),
                apiClient.request(`/api/tasks/${task.id}/annotations`)
            ]);
            if (!imgRes.ok || !lblRes.ok || !annRes.ok) throw new Error('Fetch failed.');
            const [imgData, lblData, annData] = await Promise.all([imgRes.json(), lblRes.json(), annRes.json()]);

            const imgs = imgData.map(img => ({ ...img, url: `data:image/png;base64,${img.data}` }));
            setImages(imgs);

            if (imgs.length > 0 && (!selectedImage || !imgs.some(i => i.id === selectedImage.id))) {
                setSelectedImage(imgs[0]);
            } else if (imgs.length === 0) {
                setSelectedImage(null);
            }

            setLabels(lblData);
            setAnnotations(annData.reduce((acc, ann) => {
                if (!acc[ann.image_id]) acc[ann.image_id] = [];
                acc[ann.image_id].push(ann);
                return acc;
            }, {}));

        } catch (err) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    }, [task.id, selectedImage]);

    useEffect(() => {
        setIsLoading(true);
        fetchData();
    }, [task.id]); // Removed fetchData from deps to avoid loop on annotation

    const handleAnnUpdate = () => fetchData(); // Just refetch all data on update

    const handleImageNavigation = (direction) => {
        if (!selectedImage) return;
        const currentIndex = images.findIndex(img => img.id === selectedImage.id);
        const nextIndex = currentIndex + direction;
        if (nextIndex >= 0 && nextIndex < images.length) {
            setSelectedImage(images[nextIndex]);
        }
    };

    if (isLoading) return <Spinner />;
    if (error) return <div className="error-text">{error}</div>;

    const currentIndex = selectedImage ? images.findIndex(img => img.id === selectedImage.id) : -1;

    return (
        <div className="workspace-container">
            <button onClick={onBack} className="btn btn--secondary back-button">&larr; Back to Tasks</button>
            <div className="workspace-layout">
                <ImageListPanel images={images} selectedImageId={selectedImage?.id} onSelectImage={setSelectedImage} annotations={annotations} />
                <div className="main-panel">
                    {selectedImage ? (
                        <div className="canvas-area">
                            <LabelingCanvas key={selectedImage.id} image={selectedImage} labels={labels} existingAnnotations={annotations[selectedImage.id] || []} onAnnotationUpdate={handleAnnUpdate} />
                            <div className="navigation-controls">
                                <button className="btn btn--secondary" onClick={() => handleImageNavigation(-1)} disabled={currentIndex <= 0}>&larr; Previous</button>
                                <span>{currentIndex + 1} / {images.length}</span>
                                <button className="btn btn--secondary" onClick={() => handleImageNavigation(1)} disabled={currentIndex >= images.length - 1}>Next &rarr;</button>
                            </div>
                        </div>
                    ) : (
                        <div className="canvas-container-placeholder">
                            {images.length > 0 ? 'Select an image to start labeling' : 'This task has no images.'}
                        </div>
                    )}
                </div>
                <LabelManager labels={labels} onLabelsUpdate={fetchData} />
            </div>
        </div>
    );
}

function ImageListPanel({ images, selectedImageId, onSelectImage, annotations }) {
    const listContainerRef = useRef(null);

    useEffect(() => {
        const selectedItem = listContainerRef.current?.querySelector('.image-list-item--selected');
        if (selectedItem) {
            selectedItem.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }, [selectedImageId]);

    return (
        <div className="side-panel">
            <h4 className="panel-title">Images ({images.length})</h4>
            <div ref={listContainerRef} className="image-list">
                {images.map(img => {
                    const isLabeled = (annotations[img.id]?.length > 0) || img.status === 'labeled';
                    const isSelected = img.id === selectedImageId;
                    return (
                        <div key={img.id} className={`image-list-item ${isSelected ? 'image-list-item--selected' : ''}`} onClick={() => onSelectImage(img)}>
                            <span className="image-list-item__name">{img.original_filename}</span>
                            {isLabeled && <span className="image-list-item__checkmark" title="Labeled">✔</span>}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

function LabelingCanvas({ image, labels, existingAnnotations, onAnnotationUpdate }) {
    const canvasRef = useRef(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const [newBox, setNewBox] = useState(null);
    const [startPoint, setStartPoint] = useState({ x: 0, y: 0 });
    const [showLabelSelector, setShowLabelSelector] = useState(false);
    const [hoveredAnnId, setHoveredAnnId] = useState(null);

    const getCanvasPoint = (e) => {
        const canvas = canvasRef.current;
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        const clientX = e.clientX ?? e.touches?.[0]?.clientX;
        const clientY = e.clientY ?? e.touches?.[0]?.clientY;
        if (clientX === undefined) return null;
        return {
            x: (clientX - rect.left) * (canvas.width / rect.width),
            y: (clientY - rect.top) * (canvas.height / rect.height)
        };
    };

    const isPointInBox = (point, box) => (point.x >= box.x && point.x <= box.x + box.width && point.y >= box.y && point.y <= box.y + box.height);

    const draw = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const img = new Image();
        img.crossOrigin = "Anonymous";
        img.src = image.url;
        img.onload = () => {
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0);
            const labelMap = new Map(labels.map(l => [l.id, l]));
            existingAnnotations.forEach(ann => {
                const isHovered = ann.id === hoveredAnnId;
                const label = labelMap.get(ann.label_id);
                const { x, y, width, height } = ann.bounding_box;
                ctx.lineWidth = isHovered ? 5 : 3;
                ctx.strokeStyle = isHovered ? '#ff4757' : '#2ed573';
                ctx.strokeRect(x, y, width, height);
                if (label) {
                    const txt = label.name;
                    ctx.font = 'bold 16px Inter, sans-serif';
                    const m = ctx.measureText(txt);
                    ctx.fillStyle = ctx.strokeStyle;
                    ctx.fillRect(x, y - 20, m.width + 12, 20);
                    ctx.fillStyle = 'white';
                    ctx.fillText(txt, x + 6, y - 5);
                }
                if (isHovered) {
                    ctx.fillStyle = '#ff4757';
                    ctx.fillRect(x + width - 24, y, 24, 24);
                    ctx.strokeStyle = 'white';
                    ctx.lineWidth = 2;
                    ctx.font = 'bold 16px Inter';
                    ctx.strokeText('×', x + width - 17, y + 17);
                }
            });
            if (newBox) {
                ctx.strokeStyle = '#00f6d2';
                ctx.lineWidth = 2;
                ctx.setLineDash([6, 3]);
                ctx.strokeRect(newBox.x, newBox.y, newBox.width, newBox.height);
                ctx.setLineDash([]);
            }
        };
        img.onerror = () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.font = '24px Inter, sans-serif';
            ctx.fillStyle = '#e74c3c';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('Could not load image.', canvas.width / 2, canvas.height / 2);
        };
    }, [image.url, existingAnnotations, newBox, hoveredAnnId, labels]);

    useEffect(() => {
        draw();
    }, [draw]);

    const handleDelete = async (annId) => {
        if (!window.confirm("Delete annotation?")) return;
        try {
            const res = await apiClient.request(`/api/annotations/${annId}`, { method: 'DELETE' });
            if (!res.ok) throw new Error((await res.json()).detail || 'Failed');
            onAnnotationUpdate();
        } catch (err) {
            alert(`Error: ${err.message}`);
        }
    };

    const handleMouseDown = (e) => {
        e.preventDefault();
        const p = getCanvasPoint(e);
        if (!p || showLabelSelector) return;
        if (hoveredAnnId) {
            const ann = existingAnnotations.find(a => a.id === hoveredAnnId);
            if (ann) {
                const { x, y, width } = ann.bounding_box;
                if (isPointInBox(p, { x: x + width - 24, y, width: 24, height: 24 })) {
                    handleDelete(hoveredAnnId);
                    return;
                }
            }
        }
        setIsDrawing(true);
        setStartPoint(p);
        setNewBox(null);
    };

    const handleMouseMove = (e) => {
        e.preventDefault();
        const p = getCanvasPoint(e);
        if (!p) return;
        if (isDrawing) {
            setNewBox({
                x: Math.min(startPoint.x, p.x),
                y: Math.min(startPoint.y, p.y),
                width: Math.abs(startPoint.x - p.x),
                height: Math.abs(startPoint.y - p.y)
            });
        } else if (!showLabelSelector) {
            const ann = existingAnnotations.slice().reverse().find(a => isPointInBox(p, a.bounding_box));
            setHoveredAnnId(ann ? ann.id : null);
        }
    };

    const handleMouseUp = () => {
        if (!isDrawing) return;
        setIsDrawing(false);
        if (newBox?.width > 10 && newBox?.height > 10) {
            setShowLabelSelector(true);
        } else {
            setNewBox(null);
        }
    };

    const handleSave = async (labelData) => {
        if (!newBox) return;
        try {
            const res = await apiClient.request(`/api/images/${image.id}/annotations`, {
                method: 'POST',
                body: JSON.stringify({ label_id: labelData.id, bounding_box: newBox })
            });
            if (!res.ok) throw new Error((await res.json()).detail || 'Failed');
            onAnnotationUpdate();
        } catch (err) {
            alert(`Error: ${err.message}`);
        } finally {
            setShowLabelSelector(false);
            setNewBox(null);
        }
    };

    return (
        <div className="canvas-container">
            <canvas ref={canvasRef} onMouseDown={handleMouseDown} onMouseMove={handleMouseMove} onMouseUp={handleMouseUp} onMouseLeave={() => { setHoveredAnnId(null); setIsDrawing(false); }} className="labeling-canvas" />
            {showLabelSelector && (
                <LabelSelector labels={labels} onSave={handleSave} onCancel={() => { setShowLabelSelector(false); setNewBox(null); }} />
            )}
        </div>
    );
}

function LabelSelector({ labels, onSave, onCancel }) {
    const [selected, setSelected] = useState(labels[0]?.id || '');

    useEffect(() => {
        if (labels.length > 0 && !selected) setSelected(labels[0].id);
    }, [labels, selected]);

    const handleSubmit = (e) => {
        e.preventDefault();
        if (labels.length === 0) {
            alert("Please create a label first.");
            return;
        }
        if (!selected) {
            alert("Please select a label.");
            return;
        }
        onSave({ id: parseInt(selected, 10) });
    };

    return (
        <div className="label-selector">
            <form onSubmit={handleSubmit}>
                <h4 className="label-selector__title">Assign Label</h4>
                {labels.length > 0 ? (
                    <select value={selected} onChange={(e) => setSelected(e.target.value)} className="select-input" autoFocus>
                        {labels.map(l => (<option key={l.id} value={l.id}>{l.name}</option>))}
                    </select>
                ) : (
                    <p className="no-data">No labels available.</p>
                )}
                <div className="label-selector__actions">
                    <button type="button" onClick={onCancel} className="btn btn--secondary">Cancel</button>
                    <button type="submit" className="btn btn--primary" disabled={labels.length === 0}>Save</button>
                </div>
            </form>
        </div>
    );
}

function LabelManager({ labels, onLabelsUpdate }) {
    const [name, setName] = useState('');

    const handleCreate = async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        try {
            const res = await apiClient.request(`/api/labels`, {
                method: 'POST',
                body: JSON.stringify({ name }),
            });
            if (!res.ok) throw new Error((await res.json()).detail || 'Failed to create label');
            setName('');
            onLabelsUpdate();
        } catch (err) {
            alert(`Error: ${err.message}`);
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm("Are you sure you want to delete this label? This cannot be undone.")) return;
        try {
            const res = await apiClient.request(`/api/labels/${id}`, { method: 'DELETE' });
            if (!res.ok) throw new Error((await res.json()).detail || 'Failed to delete label');
            onLabelsUpdate();
        } catch (err) {
            alert(`Error: ${err.message}`);
        }
    };

    return (
        <div className="side-panel side-panel--right">
            <h4 className="panel-title">Manage Labels</h4>
            <div className="label-list">
                {labels.length === 0 ? <p className="no-data">No labels created yet.</p> : labels.map(l => (
                    <div key={l.id} className="label-item">
                        <span>{l.name}</span>
                        <button onClick={() => handleDelete(l.id)} className="delete-button" title={`Delete "${l.name}"`}>&times;</button>
                    </div>
                ))}
            </div>
            <form onSubmit={handleCreate} className="label-create-form">
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="New label name..." className="text-input" />
                <button type="submit" className="btn btn--primary" style={{ width: '100%' }} disabled={!name.trim()}>Add Label</button>
            </form>
        </div>
    );
}