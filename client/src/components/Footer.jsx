import { Link } from 'react-router-dom';
import { Armchair } from 'lucide-react';
import { EVENT_CATEGORIES } from '../utils/formatters';

export const Footer = () => (
  <footer className="footer">
    <div className="container">
      <div className="footer-grid">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <span className="brand-mark" aria-hidden="true">
              <Armchair size={20} />
            </span>
            <span style={{ color: '#ffffff', fontWeight: 800, fontSize: '1.2rem' }}>SeatMate</span>
          </div>
          <p style={{ color: '#94a3b8', maxWidth: 340 }}>
            Your seat. Your event. Your experience. Real-time seat availability, atomic reservations,
            and effortless ticket management.
          </p>
        </div>

        <div>
          <p className="footer-heading">Explore</p>
          <div className="footer-links">
            <Link to="/">Home</Link>
            <Link to="/events">Browse All Events</Link>
            <Link to="/my-bookings">My Bookings</Link>
            <Link to="/login">Customer Sign In</Link>
          </div>
        </div>

        <div>
          <p className="footer-heading">Event Categories</p>
          <div className="footer-links">
            {EVENT_CATEGORIES.slice(0, 5).map((category) => (
              <Link key={category} to={`/events?category=${encodeURIComponent(category)}`}>
                {category}
              </Link>
            ))}
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        <span>&copy; {new Date().getFullYear()} SeatMate. All rights reserved.</span>
        <span>Real-Time MERN Event Reservation Platform</span>
      </div>
    </div>
  </footer>
);

