import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Armchair, LayoutDashboard, LogOut, Menu, Ticket, User, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Navbar = () => {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  const closeMenu = () => setMobileOpen(false);

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand-link" onClick={closeMenu}>
          <span className="brand-mark" aria-hidden="true">
            <Armchair size={21} />
          </span>
          <span>
            <span className="brand-name">SeatMate</span>
            <span className="brand-tagline">Your seat. Your event. Your experience.</span>
          </span>
        </Link>

        <nav className="nav-links" aria-label="Main navigation">
          <NavLink to="/" end className="nav-link">
            Home
          </NavLink>
          <NavLink to="/events" className="nav-link">
            Events
          </NavLink>
          {isAuthenticated && (
            <NavLink to="/my-bookings" className="nav-link">
              My Bookings
            </NavLink>
          )}
          {isAdmin && (
            <NavLink to="/admin" className="nav-link">
              Admin Dashboard
            </NavLink>
          )}
        </nav>

        <div className="nav-actions">
          {isAuthenticated ? (
            <>
              <span className="user-pill">
                <User size={15} />
                {user.name}
                {isAdmin && <span className="badge badge-orange">Admin</span>}
              </span>
              <button type="button" className="btn btn-outline btn-sm" onClick={handleLogout}>
                <LogOut size={15} />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-outline btn-sm">
                Log In
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm">
                Sign Up
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="mobile-menu-btn"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {mobileOpen && (
        <div className="mobile-drawer">
          <NavLink to="/" end className="nav-link" onClick={closeMenu}>
            Home
          </NavLink>
          <NavLink to="/events" className="nav-link" onClick={closeMenu}>
            Browse Events
          </NavLink>
          {isAuthenticated && (
            <NavLink to="/my-bookings" className="nav-link" onClick={closeMenu}>
              <Ticket size={16} style={{ marginRight: 6, verticalAlign: 'text-bottom' }} />
              My Bookings
            </NavLink>
          )}
          {isAdmin && (
            <NavLink to="/admin" className="nav-link" onClick={closeMenu}>
              <LayoutDashboard size={16} style={{ marginRight: 6, verticalAlign: 'text-bottom' }} />
              Admin Dashboard
            </NavLink>
          )}
          <div style={{ display: 'flex', gap: 10, paddingTop: 8 }}>
            {isAuthenticated ? (
              <button type="button" className="btn btn-outline btn-sm" onClick={handleLogout}>
                <LogOut size={15} />
                Logout ({user.name})
              </button>
            ) : (
              <>
                <Link to="/login" className="btn btn-outline btn-sm" onClick={closeMenu}>
                  Log In
                </Link>
                <Link to="/register" className="btn btn-primary btn-sm" onClick={closeMenu}>
                  Sign Up
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

