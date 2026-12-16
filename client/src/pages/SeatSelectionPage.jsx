import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, MapPin, Radio, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getEventSeats, holdSeats, releaseHold } from '../services/seatService';
import { createBooking } from '../services/bookingService';
import { getSocket, joinEventRoom, leaveEventRoom } from '../services/socket';
import { formatEventDate, getErrorMessage } from '../utils/formatters';
import { SeatGrid } from '../components/SeatGrid';
import { BookingSummary } from '../components/BookingSummary';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StateFeedback';

const HOLD_STORAGE_KEY_PREFIX = 'seatmate_hold_';

export const SeatSelectionPage = () => {
  const { id: eventId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, user } = useAuth();

  const [event, setEvent] = useState(null);
  const [seats, setSeats] = useState([]);
  const [selectedSeatIds, setSelectedSeatIds] = useState([]);
  const [activeHold, setActiveHold] = useState(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [liveNotice, setLiveNotice] = useState('');
  const [socketConnected, setSocketConnected] = useState(false);
  const [submittingHold, setSubmittingHold] = useState(false);
  const [confirmingBooking, setConfirmingBooking] = useState(false);
  const [releasingHold, setReleasingHold] = useState(false);

  const holdStorageKey = `${HOLD_STORAGE_KEY_PREFIX}${eventId}_${user?._id || 'guest'}`;

  const loadSeats = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const data = await getEventSeats(eventId);
      setEvent(data.event);
      setSeats(data.seats || []);

      // Restore active hold for current user if still valid in DB
      const savedRaw = localStorage.getItem(holdStorageKey);
      if (savedRaw && isAuthenticated) {
        try {
          const saved = JSON.parse(savedRaw);
          const expiresMs = new Date(saved.holdExpiresAt).getTime();
          const matchingHeldSeats = (data.seats || []).filter(
            (s) => s.status === 'held' && s.isHeldByCurrentUser
          );
          if (expiresMs > Date.now() && matchingHeldSeats.length > 0) {
            setActiveHold({
              holdToken: saved.holdToken,
              holdExpiresAt: saved.holdExpiresAt,
              seats: matchingHeldSeats,
            });
            setSelectedSeatIds(matchingHeldSeats.map((s) => s._id));
          } else {
            localStorage.removeItem(holdStorageKey);
            setActiveHold(null);
          }
        } catch {
          localStorage.removeItem(holdStorageKey);
        }
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load event seating chart.'));
    } finally {
      setLoading(false);
    }
  }, [eventId, holdStorageKey, isAuthenticated]);

  useEffect(() => {
    loadSeats();
  }, [loadSeats]);

  // Real-time Socket.IO room subscription for live seat state updates
  useEffect(() => {
    const socket = getSocket();

    const handleConnect = () => {
      setSocketConnected(true);
      joinEventRoom(eventId);
    };

    const handleDisconnect = () => {
      setSocketConnected(false);
    };

    const handleSeatStateEvent = (eventType, label) => (payload) => {
      if (payload?.eventId && payload.eventId !== eventId) return;

      const affectedIds = new Set(payload?.seatIds || []);
      if (
        affectedIds.size > 0 &&
        (eventType === 'seat-held' || eventType === 'seat-booked')
      ) {
        setSelectedSeatIds((prev) => prev.filter((id) => !affectedIds.has(id)));
      }

      if (payload?.seatNumbers?.length) {
        setLiveNotice(
          `Live update: seat${payload.seatNumbers.length > 1 ? 's' : ''} ${payload.seatNumbers.join(
            ', '
          )} ${label}.`
        );
      }

      loadSeats();
    };

    const onSeatHeld = handleSeatStateEvent('seat-held', 'temporarily held');
    const onSeatReleased = handleSeatStateEvent('seat-released', 'now available');
    const onSeatBooked = handleSeatStateEvent('seat-booked', 'booked');
    const onSeatCancelled = handleSeatStateEvent('seat-cancelled', 'released from cancelled booking');

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('seat-held', onSeatHeld);
    socket.on('seat-released', onSeatReleased);
    socket.on('seat-booked', onSeatBooked);
    socket.on('seat-cancelled', onSeatCancelled);

    if (socket.connected) {
      setSocketConnected(true);
      joinEventRoom(eventId);
    } else {
      socket.connect();
    }

    return () => {
      leaveEventRoom(eventId);
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('seat-held', onSeatHeld);
      socket.off('seat-released', onSeatReleased);
      socket.off('seat-booked', onSeatBooked);
      socket.off('seat-cancelled', onSeatCancelled);
    };
  }, [eventId, loadSeats]);

  // Live countdown timer for active 5-minute hold
  useEffect(() => {
    if (!activeHold?.holdExpiresAt) {
      setRemainingSeconds(0);
      return undefined;
    }

    const updateTimer = () => {
      const diffSec = Math.floor(
        (new Date(activeHold.holdExpiresAt).getTime() - Date.now()) / 1000
      );
      if (diffSec <= 0) {
        setRemainingSeconds(0);
        setActiveHold(null);
        setSelectedSeatIds([]);
        localStorage.removeItem(holdStorageKey);
        setActionError('Your 5-minute seat hold expired. Please select available seats again.');
        loadSeats();
        return false;
      }
      setRemainingSeconds(diffSec);
      return true;
    };

    if (!updateTimer()) return undefined;
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [activeHold, holdStorageKey, loadSeats]);

  const handleToggleSeat = (seat) => {
    if (activeHold) return;
    setActionError('');
    setSelectedSeatIds((prev) => {
      if (prev.includes(seat._id)) {
        return prev.filter((id) => id !== seat._id);
      }
      if (prev.length >= 10) {
        setActionError('You can select up to 10 seats per reservation.');
        return prev;
      }
      return [...prev, seat._id];
    });
  };

  const selectedSeats = useMemo(
    () => seats.filter((s) => selectedSeatIds.includes(s._id)),
    [seats, selectedSeatIds]
  );

  const handleHoldSeats = async () => {
    setActionError('');
    if (!isAuthenticated) {
      navigate('/login', { state: { from: location } });
      return;
    }
    if (selectedSeatIds.length === 0) return;

    try {
      setSubmittingHold(true);
      const data = await holdSeats(eventId, selectedSeatIds);
      const holdPayload = {
        holdToken: data.holdToken,
        holdExpiresAt: data.holdExpiresAt,
        seats: data.seats,
      };
      localStorage.setItem(holdStorageKey, JSON.stringify(holdPayload));
      setActiveHold(holdPayload);
      setRemainingSeconds(data.expiresInSeconds || 300);
      await loadSeats();
    } catch (err) {
      setActionError(
        getErrorMessage(err, 'Could not hold selected seats. Some seats may have been taken.')
      );
      setSelectedSeatIds([]);
      await loadSeats();
    } finally {
      setSubmittingHold(false);
    }
  };

  const handleReleaseHold = async () => {
    if (!activeHold?.holdToken) return;
    setActionError('');
    try {
      setReleasingHold(true);
      await releaseHold(eventId, activeHold.holdToken);
      localStorage.removeItem(holdStorageKey);
      setActiveHold(null);
      setSelectedSeatIds([]);
      await loadSeats();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to release seat hold.'));
      await loadSeats();
    } finally {
      setReleasingHold(false);
    }
  };

  const handleConfirmBooking = async () => {
    if (!activeHold?.holdToken) return;
    setActionError('');
    try {
      setConfirmingBooking(true);
      const data = await createBooking({
        eventId,
        holdToken: activeHold.holdToken,
        seatIds: activeHold.seats.map((s) => s._id),
      });
      localStorage.removeItem(holdStorageKey);
      setActiveHold(null);
      setSelectedSeatIds([]);
      navigate(`/bookings/${data.booking._id}/confirmation`, {
        state: { booking: data.booking },
      });
    } catch (err) {
      setActionError(getErrorMessage(err, 'Could not confirm booking. Please check your hold.'));
      localStorage.removeItem(holdStorageKey);
      setActiveHold(null);
      setSelectedSeatIds([]);
      await loadSeats();
    } finally {
      setConfirmingBooking(false);
    }
  };

  if (loading && !event) {
    return (
      <div className="container section">
        <LoadingSpinner message="Loading interactive seating chart..." />
      </div>
    );
  }

  if (error && !event) {
    return (
      <div className="container section">
        <ErrorBanner message={error} onRetry={loadSeats} />
      </div>
    );
  }

  return (
    <div className="container section">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 20,
        }}
      >
        <Link to={`/events/${eventId}`} className="btn btn-outline btn-sm">
          <ArrowLeft size={15} /> Back to Event
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className={`badge ${socketConnected ? 'badge-teal' : 'badge-slate'}`}>
            <Radio size={13} />
            {socketConnected ? 'Live Updates Active' : 'Connecting Live Updates...'}
          </span>
          <button type="button" className="btn btn-outline btn-sm" onClick={loadSeats}>
            <RefreshCw size={15} /> Refresh Seats
          </button>
        </div>
      </div>

      {event && (
        <div style={{ marginBottom: 24 }}>
          <h1 className="section-title">{event.title}</h1>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 8 }}>
            <span className="event-meta-row">
              <Calendar size={16} color="#6d28d9" />
              {formatEventDate(event.date)} at {event.startTime}
            </span>
            <span className="event-meta-row">
              <MapPin size={16} color="#ea580c" />
              {event.venue}
            </span>
          </div>
        </div>
      )}

      {liveNotice && (
        <div className="alert alert-info" style={{ marginBottom: 14 }}>
          {liveNotice}
        </div>
      )}

      {actionError && (
        <div style={{ marginBottom: 18 }}>
          <ErrorBanner message={actionError} />
        </div>
      )}

      {seats.length === 0 ? (
        <EmptyState
          title="No seats configured"
          description="This event does not currently have any seats available to book."
          actionLabel="Browse Events"
          actionTo="/events"
        />
      ) : (
        <div className="seat-page-layout">
          <SeatGrid
            seats={seats}
            selectedSeatIds={selectedSeatIds}
            onToggleSeat={handleToggleSeat}
            screenLabel={event?.layoutConfig?.screenLabel || 'MAIN STAGE / SCREEN'}
            disabled={Boolean(activeHold) || submittingHold || confirmingBooking}
          />

          <BookingSummary
            selectedSeats={selectedSeats}
            activeHold={activeHold}
            remainingSeconds={remainingSeconds}
            isAuthenticated={isAuthenticated}
            submittingHold={submittingHold}
            confirmingBooking={confirmingBooking}
            releasingHold={releasingHold}
            onHoldSeats={handleHoldSeats}
            onConfirmBooking={handleConfirmBooking}
            onReleaseHold={handleReleaseHold}
            onClearSelection={() => setSelectedSeatIds([])}
          />
        </div>
      )}
    </div>
  );
};
