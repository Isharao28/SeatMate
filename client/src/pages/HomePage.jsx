import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Clapperboard,
  GraduationCap,
  Mic,
  Music,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
  Zap,
} from 'lucide-react';
import { getEvents } from '../services/eventService';
import { EVENT_CATEGORIES, getErrorMessage } from '../utils/formatters';
import { EventCard } from '../components/EventCard';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StateFeedback';

const CATEGORY_META = {
  'Cinema screenings': { icon: Clapperboard, bg: '#f5f3ff', color: '#6d28d9' },
  'College events': { icon: GraduationCap, bg: '#f0fdfa', color: '#0d9488' },
  Workshops: { icon: Wrench, bg: '#fff7ed', color: '#ea580c' },
  Seminars: { icon: Mic, bg: '#f5f3ff', color: '#6d28d9' },
  Conferences: { icon: Users, bg: '#f0fdfa', color: '#0d9488' },
  Concerts: { icon: Music, bg: '#fff7ed', color: '#ea580c' },
  'General events': { icon: Calendar, bg: '#f5f3ff', color: '#6d28d9' },
};

export const HomePage = () => {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [featuredEvents, setFeaturedEvents] = useState([]);
  const [upcomingEvents, setUpcomingEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadHomeEvents = async () => {
    try {
      setLoading(true);
      setError('');
      const [featuredRes, upcomingRes] = await Promise.all([
        getEvents({ featured: 'true', limit: 3, sort: 'date_asc' }),
        getEvents({ limit: 6, sort: 'date_asc' }),
      ]);
      setFeaturedEvents(featuredRes.events || []);
      setUpcomingEvents(upcomingRes.events || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load events right now.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHomeEvents();
  }, []);

  const handleHeroSearch = (e) => {
    e.preventDefault();
    const query = searchTerm.trim();
    navigate(query ? `/events?search=${encodeURIComponent(query)}` : '/events');
  };

  return (
    <>
      <section className="hero">
        <div className="container hero-content">
          <div className="hero-pill">
            <Sparkles size={15} />
            Live Seat Maps &amp; Instant Locking
          </div>
          <h1>Your seat. Your event. Your experience.</h1>
          <p className="hero-subtitle">
            Discover cinema premieres, live concerts, conferences, and hands-on workshops. Pick your
            exact seat in real time with protected 5-minute holds.
          </p>

          <form className="hero-search-form" onSubmit={handleHeroSearch}>
            <div className="hero-search-input-wrap">
              <Search size={20} />
              <input
                type="search"
                className="hero-search-input"
                placeholder="Search by event title or venue (e.g., IMAX, Arena, Summit)..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Search events"
              />
            </div>
            <button type="submit" className="btn btn-primary btn-lg">
              Find Events
            </button>
          </form>

          <div className="hero-stats">
            <span className="hero-stat-item">
              <Zap size={16} color="#5eead4" />
              Real-time seat availability
            </span>
            <span className="hero-stat-item">
              <ShieldCheck size={16} color="#fdba74" />
              Atomic duplicate-booking prevention
            </span>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">Explore Event Categories</h2>
              <p className="section-subtitle">
                Jump straight into the experiences that match your schedule.
              </p>
            </div>
            <Link to="/events" className="btn btn-outline btn-sm">
              All Events <ArrowRight size={15} />
            </Link>
          </div>

          <div className="categories-grid">
            {EVENT_CATEGORIES.map((category) => {
              const meta = CATEGORY_META[category] || CATEGORY_META['General events'];
              const Icon = meta.icon;
              return (
                <Link
                  key={category}
                  to={`/events?category=${encodeURIComponent(category)}`}
                  className="category-card"
                >
                  <span
                    className="category-icon-box"
                    style={{ backgroundColor: meta.bg, color: meta.color }}
                  >
                    <Icon size={20} />
                  </span>
                  <span style={{ fontWeight: 700, fontSize: '0.96rem' }}>{category}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 12 }}>
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">Featured Events</h2>
              <p className="section-subtitle">Handpicked headline screenings, tours, and summits.</p>
            </div>
            <Link to="/events" className="btn btn-outline btn-sm">
              View Catalog <ArrowRight size={15} />
            </Link>
          </div>

          {loading && <LoadingSpinner message="Loading featured events..." />}
          {!loading && error && <ErrorBanner message={error} onRetry={loadHomeEvents} />}
          {!loading && !error && featuredEvents.length === 0 && (
            <EmptyState
              title="No featured events yet"
              description="Check the full catalog to see all upcoming events."
              actionLabel="Browse Events"
              actionTo="/events"
            />
          )}
          {!loading && !error && featuredEvents.length > 0 && (
            <div className="events-grid">
              {featuredEvents.map((event) => (
                <EventCard key={event._id} event={event} />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section" style={{ paddingTop: 12 }}>
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">Upcoming Events</h2>
              <p className="section-subtitle">Reserve your preferred seats before they fill up.</p>
            </div>
            <Link to="/events" className="btn btn-primary btn-sm">
              Explore All <ArrowRight size={15} />
            </Link>
          </div>

          {!loading && !error && upcomingEvents.length === 0 && (
            <EmptyState
              title="No upcoming events available"
              description="New events will appear here as soon as organizers publish them."
            />
          )}

          {!loading && !error && upcomingEvents.length > 0 && (
            <div className="events-grid">
              {upcomingEvents.map((event) => (
                <EventCard key={event._id} event={event} />
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
};

