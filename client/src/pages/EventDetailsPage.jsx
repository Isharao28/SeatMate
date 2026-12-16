import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Armchair, ArrowLeft, Calendar, Clock, MapPin, Tag, Ticket } from 'lucide-react';
import { getEventById } from '../services/eventService';
import { formatCurrency, formatEventDate, getErrorMessage } from '../utils/formatters';
import { ErrorBanner, LoadingSpinner } from '../components/StateFeedback';

export const EventDetailsPage = () => {
  const { id } = useParams();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadEvent = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const data = await getEventById(id);
      setEvent(data.event);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load event details.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadEvent();
  }, [loadEvent]);

  if (loading) {
    return (
      <div className="container section">
        <LoadingSpinner message="Loading event details..." />
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="container section">
        <ErrorBanner message={error || 'Event not found.'} onRetry={loadEvent} />
        <div style={{ marginTop: 16 }}>
          <Link to="/events" className="btn btn-outline btn-sm">
            <ArrowLeft size={15} /> Back to Events
          </Link>
        </div>
      </div>
    );
  }

  const available = event.seatSummary?.availableSeats ?? 0;
  const held = event.seatSummary?.heldSeats ?? 0;
  const booked = event.seatSummary?.bookedSeats ?? 0;
  const total = event.seatSummary?.totalSeats ?? event.totalSeats;
  const isBookable =
    event.status !== 'cancelled' && event.status !== 'completed' && available > 0;

  return (
    <div className="container section">
      <div style={{ marginBottom: 20 }}>
        <Link to="/events" className="btn btn-outline btn-sm">
          <ArrowLeft size={15} /> All Events
        </Link>
      </div>

      <div className="details-layout">
        <div>
          <img
            src={event.image}
            alt={event.title}
            className="details-hero-img"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />

          <div className="card" style={{ padding: 24, marginTop: 20 }}>
            <h2 style={{ marginBottom: 12 }}>About This Event</h2>
            <p style={{ color: 'var(--text-secondary)', whiteSpace: 'pre-line' }}>
              {event.description}
            </p>
          </div>
        </div>

        <div className="card" style={{ padding: 28 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
            <span className="badge badge-purple">{event.category}</span>
            <span
              className={`badge ${
                event.status === 'cancelled'
                  ? 'badge-red'
                  : event.status === 'completed'
                  ? 'badge-slate'
                  : 'badge-teal'
              }`}
            >
              {event.status}
            </span>
          </div>

          <h1 style={{ fontSize: 'clamp(1.5rem, 2.6vw, 2rem)', marginBottom: 18 }}>
            {event.title}
          </h1>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 22 }}>
            <div className="event-meta-row">
              <Calendar size={18} color="#6d28d9" />
              <span>{formatEventDate(event.date)}</span>
            </div>
            <div className="event-meta-row">
              <Clock size={18} color="#0d9488" />
              <span>Starts at {event.startTime}</span>
            </div>
            <div className="event-meta-row">
              <MapPin size={18} color="#ea580c" />
              <span>
                <strong>{event.venue}</strong> &mdash; {event.address}
              </span>
            </div>
            <div className="event-meta-row">
              <Tag size={18} color="#6d28d9" />
              <span>
                Standard from <strong>{formatCurrency(event.price)}</strong> &bull; Premium{' '}
                <strong>{formatCurrency(event.price * 1.25)}</strong> &bull; VIP{' '}
                <strong>{formatCurrency(event.price * 1.5)}</strong>
              </span>
            </div>
          </div>

          <div
            style={{
              background: 'var(--bg-muted)',
              borderRadius: 'var(--radius-md)',
              padding: 16,
              marginBottom: 22,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <Ticket size={17} color="#6d28d9" />
              <strong>Live Seat Availability</strong>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <span className="badge badge-green">{available} Available</span>
              <span className="badge badge-orange">{held} Held</span>
              <span className="badge badge-red">{booked} Booked</span>
              <span className="badge badge-slate">{total} Total</span>
            </div>
          </div>

          {isBookable ? (
            <Link to={`/events/${event._id}/seats`} className="btn btn-primary btn-lg" style={{ width: '100%' }}>
              <Armchair size={19} />
              Book Now &mdash; Select Seats
            </Link>
          ) : (
            <button type="button" className="btn btn-outline btn-lg" style={{ width: '100%' }} disabled>
              {available === 0 ? 'Sold Out' : `Event ${event.status}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

