import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Droplet, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { validateLoginForm } from '../utils/validation';
import LoadingSpinner from '../components/LoadingSpinner';

function LoginPage() {
  const { user, loading, login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return <LoadingSpinner fullScreen message="Loading Sweety..." />;
  }

  if (user) {
    return (
      <Navigate
        to={user.role === 'doctor' ? '/doctor' : '/dashboard'}
        replace
      />
    );
  }

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
    setServerError('');
  };

  const handleFillDemo = (email, password) => {
    setForm({ email, password });
    setErrors({});
    setServerError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validateLoginForm(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSubmitting(true);
    setServerError('');

    try {
      const loggedInUser = await login({
        email: form.email.trim(),
        password: form.password,
      });
      showToast(`Welcome back, ${loggedInUser.name}!`, 'success');
      navigate(loggedInUser.role === 'doctor' ? '/doctor' : '/dashboard', {
        replace: true,
      });
    } catch (err) {
      setServerError(
        err.response?.data?.message || 'Unable to log in. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-logo">
            <Droplet size={24} strokeWidth={2.2} />
          </div>
          <h1 className="auth-title">Welcome to Sweety</h1>
          <p className="auth-subtitle">
            Log in to track your blood glucose and view daily insights.
          </p>
        </div>

        {serverError && (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} />
            <span>{serverError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="email" className="form-label">
              Email address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              className={`form-input${errors.email ? ' has-error' : ''}`}
              value={form.email}
              onChange={handleChange}
            />
            {errors.email && <span className="form-error">{errors.email}</span>}
          </div>

          <div className="form-group">
            <label htmlFor="password" className="form-label">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              className={`form-input${errors.password ? ' has-error' : ''}`}
              value={form.password}
              onChange={handleChange}
            />
            {errors.password && (
              <span className="form-error">{errors.password}</span>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-full"
            disabled={submitting}
          >
            {submitting && <span className="spinner spinner-sm" aria-hidden="true" />}
            Login
          </button>
        </form>

        <div className="demo-hint-stack">
          <div className="demo-hint">
            <span>
              Patient: <strong>demo@sweety.com</strong> / <strong>Sweety@123</strong>
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => handleFillDemo('demo@sweety.com', 'Sweety@123')}
            >
              Use Patient
            </button>
          </div>
          <div className="demo-hint">
            <span>
              Doctor: <strong>doctor@sweety.com</strong> / <strong>Doctor@123</strong>
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => handleFillDemo('doctor@sweety.com', 'Doctor@123')}
            >
              Use Doctor
            </button>
          </div>
        </div>

        <p className="auth-footer">
          Don&apos;t have an account? <Link to="/signup">Create an account</Link>
        </p>
      </div>
    </main>
  );
}

export default LoginPage;
