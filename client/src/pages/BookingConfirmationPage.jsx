import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Calendar, CheckCircle2, Clock, MapPin, Ticket, XCircle } from 'lucide-react';
import { getBookingById } from '../services/bookingService';
import { formatCurrency, formatEventDate, getErrorMessage } from '../utils/formatters';
import { ErrorBanner, LoadingSpinner } from '../components/StateFeedback';

export const BookingConfirmationPage = () => {
  const { id } = useParams();
  const location = useLocation();
  const [booking, setBooking] = useState(location.state?.booking || null);
  const [loading, setLoading] = useState(!location.state?.booking);
  const [error, setError] = useState('');

  const loadBooking = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const data = await getBookingById(id);
      setBooking(data.booking);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load booking confirmation.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!booking) {
      loadBooking();
    }
  }, [booking, loadBooking]);

  if (loading) {
    return (
      <div className="container section">
        <LoadingSpinner message="Loading booking confirmation..." />
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="container section">
        <ErrorBanner message={error || 'Booking not found.'} onRetry={loadBooking} />
      </div>
    );
  }

  const event = booking.event || booking.eventId;
  const isConfirmed = booking.status === 'confirmed';

  return (
    <div className="container section" style={{ maxWidth: 760 }}>
      <div className="card" style={{ padding: 32 }}>
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: '50%',
              margin: '0 auto 14px',
              background: isConfirmed ? '#dcfce7' : '#fee2e2',
              color: isConfirmed ? '#15803d' : '#b91c1c',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            {isConfirmed ? <CheckCircle2 size={34} /> : <XCircle size={34} />}
          </div>

          <span className={`badge ${isConfirmed ? 'badge-green' : 'badge-red'}`}>
            {booking.status.toUpperCase()}
          </span>
          <h1 style={{ marginTop: 12 }}>
            {isConfirmed ? 'Booking Confirmed!' : 'Booking Cancelled'}
          </h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: 6 }}>
            Booking Reference:{' '}
            <strong style={{ color: 'var(--purple-700)', fontSize: '1.08rem' }}>
              {booking.bookingReference}
            </strong>
          </p>
        </div>

        {event && (
          <div
            style={{
              background: 'var(--bg-muted)',
              borderRadius: 'var(--radius-md)',
              padding: 20,
              marginBottom: 22,
            }}
          >
            <span className="badge badge-purple" style={{ marginBottom: 8 }}>
              {event.category}
            </span>
            <h2 style={{ fontSize: '1.25rem', marginBottom: 12 }}>{event.title}</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="event-meta-row">
                <Calendar size={16} color="#6d28d9" />
                {formatEventDate(event.date)}
              </span>
              <span className="event-meta-row">
                <Clock size={16} color="#0d9488" />
                {event.startTime}
              </span>
              <span className="event-meta-row">
                <MapPin size={16} color="#ea580c" />
                {event.venue} {event.address ? `— ${event.address}` : ''}
              </span>
            </div>
          </div>
        )}

        <div style={{ marginBottom: 22 }}>
          <h3 style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Ticket size={18} color="#6d28d9" />
            Selected Seats ({booking.seats?.length || 0})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(booking.seats || []).map((seat) => (
              <div
                key={seat.seatId || seat.seatNumber}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                }}
              >
                <span>
                  <strong>{seat.seatNumber}</strong> &bull; Row {seat.row} &bull;{' '}
                  {String(seat.category).toUpperCase()}
                </span>
                <strong>{formatCurrency(seat.price)}</strong>
              </div>
            ))}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingTop: 16,
            borderTop: '1px solid var(--border-subtle)',
            marginBottom: 24,
          }}
        >
          <span style={{ fontWeight: 700, fontSize: '1.05rem' }}>Total Amount</span>
          <span style={{ fontWeight: 800, fontSize: '1.45rem', color: 'var(--purple-700)' }}>
            {formatCurrency(booking.totalAmount)}
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'center' }}>
          <Link to="/my-bookings" className="btn btn-primary">
            View My Bookings
          </Link>
          <Link to="/events" className="btn btn-outline">
            Browse More Events
          </Link>
        </div>
      </div>
    </div>
  );
};

