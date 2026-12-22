import { useState } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import {
  Droplet,
  LayoutDashboard,
  BarChart3,
  Stethoscope,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getInitials } from '../utils/dateUtils';

function Navbar() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const isDoctor = user?.role === 'doctor';
  const homePath = isDoctor ? '/doctor' : '/dashboard';

  const handleLogout = async () => {
    await logout();
    showToast('You have been logged out.', 'success');
    navigate('/login', { replace: true });
  };

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to={homePath} className="brand-link" onClick={() => setMenuOpen(false)}>
          <span className="brand-mark">
            <Droplet size={20} strokeWidth={2.2} />
          </span>
          <span>Sweety</span>
        </Link>

        <nav className="nav-links" aria-label="Main navigation">
          {isDoctor ? (
            <NavLink
              to="/doctor"
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              <Stethoscope size={17} />
              Doctor Portal
            </NavLink>
          ) : (
            <>
              <NavLink
                to="/dashboard"
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                <LayoutDashboard size={17} />
                Dashboard
              </NavLink>
              <NavLink
                to="/reports"
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                <BarChart3 size={17} />
                Reports
              </NavLink>
            </>
          )}
        </nav>

        <div className="nav-right">
          <div className="user-pill" title={user?.email}>
            <span className="user-avatar">{getInitials(user?.name)}</span>
            <span>{user?.name}</span>
            {isDoctor && <span className="role-badge">Doctor</span>}
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleLogout}
          >
            <LogOut size={15} />
            Logout
          </button>
        </div>

        <button
          type="button"
          className="mobile-menu-btn"
          aria-label="Toggle navigation menu"
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {menuOpen && (
        <div className="mobile-drawer">
          {isDoctor ? (
            <NavLink
              to="/doctor"
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              onClick={() => setMenuOpen(false)}
            >
              <Stethoscope size={17} />
              Doctor Portal
            </NavLink>
          ) : (
            <>
              <NavLink
                to="/dashboard"
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                onClick={() => setMenuOpen(false)}
              >
                <LayoutDashboard size={17} />
                Dashboard
              </NavLink>
              <NavLink
                to="/reports"
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                onClick={() => setMenuOpen(false)}
              >
                <BarChart3 size={17} />
                Reports
              </NavLink>
            </>
          )}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              paddingTop: '10px',
              marginTop: '4px',
              borderTop: '1px solid var(--color-border)',
            }}
          >
            <div className="user-pill">
              <span className="user-avatar">{getInitials(user?.name)}</span>
              <span>{user?.name}</span>
              {isDoctor && <span className="role-badge">Doctor</span>}
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleLogout}
            >
              <LogOut size={15} />
              Logout
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

export default Navbar;
