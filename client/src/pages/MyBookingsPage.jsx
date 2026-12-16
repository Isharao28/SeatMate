import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, MapPin, Ticket, XCircle } from 'lucide-react';
import { cancelBooking, getMyBookings } from '../services/bookingService';
import {
  formatCurrency,
  formatEventDate,
  getErrorMessage,
  isBookingUpcoming,
} from '../utils/formatters';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StateFeedback';

export const MyBookingsPage = () => {
  const [bookings, setBookings] = useState([]);
  const [activeTab, setActiveTab] = useState('upcoming');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [cancellingId, setCancellingId] = useState('');

  const loadBookings = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const data = await getMyBookings();
      setBookings(data.bookings || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load your bookings.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const upcomingBookings = useMemo(
    () => bookings.filter((b) => isBookingUpcoming(b)),
    [bookings]
  );

  const previousBookings = useMemo(
    () => bookings.filter((b) => !isBookingUpcoming(b)),
    [bookings]
  );

  const visibleBookings = activeTab === 'upcoming' ? upcomingBookings : previousBookings;

  const handleCancel = async (booking) => {
    const confirmed = window.confirm(
      `Cancel booking ${booking.bookingReference} and release ${booking.seats?.length} seat(s)?`
    );
    if (!confirmed) return;

    try {
      setCancellingId(booking._id);
      setError('');
      setActionMessage('');
      await cancelBooking(booking._id);
      setActionMessage(`Booking ${booking.bookingReference} cancelled and seats released.`);
      await loadBookings();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to cancel this booking.'));
    } finally {
      setCancellingId('');
    }
  };

  return (
    <div className="container section">
      <div className="section-header">
        <div>
          <h1 className="section-title">My Bookings</h1>
          <p className="section-subtitle">
            View your upcoming reservations, ticket details, and past booking history.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className={`btn btn-sm ${activeTab === 'upcoming' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('upcoming')}
          >
            Upcoming ({upcomingBookings.length})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${activeTab === 'previous' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('previous')}
          >
            Previous &amp; Cancelled ({previousBookings.length})
          </button>
        </div>
      </div>

      {actionMessage && (
        <div className="alert alert-success" style={{ marginBottom: 18 }}>
          {actionMessage}
        </div>
      )}

      {error && (
        <div style={{ marginBottom: 18 }}>
          <ErrorBanner message={error} onRetry={loadBookings} />
        </div>
      )}

      {loading ? (
        <LoadingSpinner message="Loading your bookings..." />
      ) : visibleBookings.length === 0 ? (
        <EmptyState
          icon={Ticket}
          title={
            activeTab === 'upcoming'
              ? 'No upcoming bookings yet'
              : 'No previous or cancelled bookings'
          }
          description={
            activeTab === 'upcoming'
              ? 'Explore live events and reserve your favorite seats.'
              : 'Completed or cancelled bookings will appear here.'
          }
          actionLabel="Browse Events"
          actionTo="/events"
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {visibleBookings.map((booking) => {
            const event = booking.eventId;
            const canCancel = isBookingUpcoming(booking);
            return (
              <article key={booking._id} className="card" style={{ padding: 22 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 14,
                    marginBottom: 14,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <span
                        className={`badge ${
                          booking.status === 'confirmed' ? 'badge-green' : 'badge-red'
                        }`}
                      >
                        {booking.status.toUpperCase()}
                      </span>
                      <span className="badge badge-purple">{booking.bookingReference}</span>
                    </div>
                    <h2 style={{ fontSize: '1.2rem' }}>{event?.title || 'Event'}</h2>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--purple-700)' }}>
                      {formatCurrency(booking.totalAmount)}
                    </div>
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      Booked {formatEventDate(booking.createdAt)}
                    </span>
                  </div>
                </div>

                {event && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, marginBottom: 14 }}>
                    <span className="event-meta-row">
                      <Calendar size={15} color="#6d28d9" />
                      {formatEventDate(event.date)}
                    </span>
                    <span className="event-meta-row">
                      <Clock size={15} color="#0d9488" />
                      {event.startTime}
                    </span>
                    <span className="event-meta-row">
                      <MapPin size={15} color="#ea580c" />
                      {event.venue}
                    </span>
                  </div>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                  {(booking.seats || []).map((seat) => (
                    <span key={seat.seatId || seat.seatNumber} className="badge badge-slate">
                      {seat.seatNumber} ({seat.category.toUpperCase()}) &bull;{' '}
                      {formatCurrency(seat.price)}
                    </span>
                  ))}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  <Link to={`/bookings/${booking._id}/confirmation`} className="btn btn-outline btn-sm">
                    View Booking Details
                  </Link>

                  {canCancel && (
                    <button
                      type="button"
                      className="btn btn-danger-outline btn-sm"
                      disabled={cancellingId === booking._id}
                      onClick={() => handleCancel(booking)}
                    >
                      <XCircle size={15} />
                      {cancellingId === booking._id ? 'Cancelling...' : 'Cancel Booking'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

