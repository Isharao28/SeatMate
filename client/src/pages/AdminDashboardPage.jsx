import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Armchair,
  BarChart3,
  Calendar,
  Edit3,
  Plus,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import {
  createEvent,
  deleteEvent,
  getEvents,
  updateEvent,
} from '../services/eventService';
import { cancelBooking, getAllBookings } from '../services/bookingService';
import {
  EVENT_CATEGORIES,
  formatCurrency,
  formatDateInputValue,
  formatEventDate,
  getErrorMessage,
} from '../utils/formatters';
import { EmptyState, ErrorBanner, LoadingSpinner } from '../components/StateFeedback';

const EMPTY_FORM = {
  title: '',
  description: '',
  category: EVENT_CATEGORIES[0],
  venue: '',
  address: '',
  date: '',
  startTime: '19:00',
  image: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80',
  price: 25,
  status: 'upcoming',
  featured: false,
  rows: 6,
  seatsPerRow: 10,
  vipRows: 1,
  premiumRows: 2,
  vipPrice: '',
  premiumPrice: '',
  standardPrice: '',
  screenLabel: 'MAIN STAGE / SCREEN',
};

export const AdminDashboardPage = () => {
  const [events, setEvents] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [activeTab, setActiveTab] = useState('events');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadDashboardData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [eventsRes, bookingsRes] = await Promise.all([
        getEvents({ status: 'all', limit: 50, sort: 'date_asc' }),
        getAllBookings({ limit: 100 }),
      ]);
      setEvents(eventsRes.events || []);
      setBookings(bookingsRes.bookings || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load admin dashboard data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const stats = useMemo(() => {
    const totalEvents = events.length;
    const confirmedBookings = bookings.filter((b) => b.status === 'confirmed').length;
    const totalSeats = events.reduce(
      (sum, e) => sum + (e.seatSummary?.totalSeats ?? e.totalSeats ?? 0),
      0
    );
    const availableSeats = events.reduce(
      (sum, e) => sum + (e.seatSummary?.availableSeats ?? 0),
      0
    );
    const bookedSeats = events.reduce(
      (sum, e) => sum + (e.seatSummary?.bookedSeats ?? 0),
      0
    );
    const occupancyPct = totalSeats > 0 ? Math.round((bookedSeats / totalSeats) * 100) : 0;

    return {
      totalEvents,
      totalBookings: bookings.length,
      confirmedBookings,
      availableSeats,
      totalSeats,
      occupancyPct,
    };
  }, [events, bookings]);

  const openCreateModal = () => {
    setEditingEventId(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (event) => {
    setEditingEventId(event._id);
    setForm({
      title: event.title || '',
      description: event.description || '',
      category: event.category || EVENT_CATEGORIES[0],
      venue: event.venue || '',
      address: event.address || '',
      date: formatDateInputValue(event.date),
      startTime: event.startTime || '19:00',
      image: event.image || '',
      price: event.price ?? 25,
      status: event.status || 'upcoming',
      featured: Boolean(event.featured),
      rows: event.layoutConfig?.rows ?? 6,
      seatsPerRow: event.layoutConfig?.seatsPerRow ?? 10,
      vipRows: 1,
      premiumRows: 2,
      vipPrice: '',
      premiumPrice: '',
      standardPrice: '',
      screenLabel: event.layoutConfig?.screenLabel || 'MAIN STAGE / SCREEN',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSaveEvent = async (e) => {
    e.preventDefault();
    setFormError('');

    const existing = editingEventId ? events.find((ev) => ev._id === editingEventId) : null;

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      category: form.category,
      venue: form.venue.trim(),
      address: form.address.trim(),
      date: form.date,
      startTime: form.startTime.trim(),
      image: form.image.trim(),
      status: form.status,
      featured: Boolean(form.featured),
    };

    if (!editingEventId || (existing && Number(form.price) !== Number(existing.price))) {
      payload.price = Number(form.price);
    }

    if (!editingEventId) {
      payload.layoutConfig = {
        rows: Number(form.rows),
        seatsPerRow: Number(form.seatsPerRow),
        vipRows: Number(form.vipRows),
        premiumRows: Number(form.premiumRows),
        screenLabel: form.screenLabel.trim() || 'MAIN STAGE / SCREEN',
        ...(form.vipPrice !== '' ? { vipPrice: Number(form.vipPrice) } : {}),
        ...(form.premiumPrice !== '' ? { premiumPrice: Number(form.premiumPrice) } : {}),
        ...(form.standardPrice !== '' ? { standardPrice: Number(form.standardPrice) } : {}),
      };
    } else {
      const layoutChanged =
        existing &&
        (Number(form.rows) !== existing.layoutConfig?.rows ||
          Number(form.seatsPerRow) !== existing.layoutConfig?.seatsPerRow ||
          form.screenLabel.trim() !== (existing.layoutConfig?.screenLabel || ''));

      if (layoutChanged || form.vipPrice !== '' || form.premiumPrice !== '' || form.standardPrice !== '') {
        payload.layoutConfig = {
          rows: Number(form.rows),
          seatsPerRow: Number(form.seatsPerRow),
          vipRows: Number(form.vipRows),
          premiumRows: Number(form.premiumRows),
          screenLabel: form.screenLabel.trim() || 'MAIN STAGE / SCREEN',
          ...(form.vipPrice !== '' ? { vipPrice: Number(form.vipPrice) } : {}),
          ...(form.premiumPrice !== '' ? { premiumPrice: Number(form.premiumPrice) } : {}),
          ...(form.standardPrice !== '' ? { standardPrice: Number(form.standardPrice) } : {}),
        };
      }
    }

    try {
      setSaving(true);
      if (editingEventId) {
        await updateEvent(editingEventId, payload);
        setFeedback('Event updated successfully.');
      } else {
        await createEvent(payload);
        setFeedback('Event and seat layout created successfully.');
      }
      setModalOpen(false);
      await loadDashboardData();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to save event.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEvent = async (event) => {
    const confirmed = window.confirm(
      `Delete "${event.title}" and its entire seat layout? Events with bookings or active holds cannot be deleted.`
    );
    if (!confirmed) return;

    try {
      setError('');
      setFeedback('');
      await deleteEvent(event._id);
      setFeedback(`Event "${event.title}" deleted.`);
      await loadDashboardData();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to delete event.'));
    }
  };

  const handleAdminCancelBooking = async (booking) => {
    const confirmed = window.confirm(
      `Cancel booking ${booking.bookingReference} and release its seats?`
    );
    if (!confirmed) return;

    try {
      setError('');
      setFeedback('');
      await cancelBooking(booking._id);
      setFeedback(`Booking ${booking.bookingReference} cancelled.`);
      await loadDashboardData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to cancel booking.'));
    }
  };

  return (
    <div className="container section">
      <div className="section-header">
        <div>
          <h1 className="section-title">Admin Dashboard</h1>
          <p className="section-subtitle">
            Manage events, configure seating layouts &amp; prices, and monitor live occupancy.
          </p>
        </div>

        <button type="button" className="btn btn-primary" onClick={openCreateModal}>
          <Plus size={18} />
          Create Event
        </button>
      </div>

      {feedback && (
        <div className="alert alert-success" style={{ marginBottom: 18 }}>
          {feedback}
        </div>
      )}

      {error && (
        <div style={{ marginBottom: 18 }}>
          <ErrorBanner message={error} onRetry={loadDashboardData} />
        </div>
      )}

      <div className="kpi-grid">
        <div className="card kpi-card">
          <div className="kpi-icon" style={{ background: 'var(--purple-100)', color: 'var(--purple-700)' }}>
            <Calendar size={22} />
          </div>
          <div>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>Total Events</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800 }}>{stats.totalEvents}</div>
          </div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-icon" style={{ background: 'var(--teal-100)', color: 'var(--teal-700)' }}>
            <Ticket size={22} />
          </div>
          <div>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>Total Bookings</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800 }}>
              {stats.totalBookings}{' '}
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--teal-700)' }}>
                ({stats.confirmedBookings} confirmed)
              </span>
            </div>
          </div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-icon" style={{ background: '#dcfce7', color: '#15803d' }}>
            <Armchair size={22} />
          </div>
          <div>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>Available Seats</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800 }}>
              {stats.availableSeats}{' '}
              <span style={{ fontSize: '0.82rem', fontWeight: 500, color: 'var(--text-muted)' }}>
                / {stats.totalSeats}
              </span>
            </div>
          </div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-icon" style={{ background: 'var(--orange-100)', color: 'var(--orange-600)' }}>
            <BarChart3 size={22} />
          </div>
          <div>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>Occupancy Rate</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800 }}>{stats.occupancyPct}%</div>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
        <button
          type="button"
          className={`btn btn-sm ${activeTab === 'events' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setActiveTab('events')}
        >
          Event &amp; Occupancy Management ({events.length})
        </button>
        <button
          type="button"
          className={`btn btn-sm ${activeTab === 'bookings' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setActiveTab('bookings')}
        >
          Booking Management ({bookings.length})
        </button>
      </div>

      {loading ? (
        <LoadingSpinner message="Loading dashboard records..." />
      ) : activeTab === 'events' ? (
        events.length === 0 ? (
          <EmptyState
            title="No events created yet"
            description="Create your first event to generate seats and open ticket reservations."
            actionLabel="Create Event"
            onAction={openCreateModal}
          />
        ) : (
          <div className="card table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Category</th>
                  <th>Date &amp; Venue</th>
                  <th>Base Price</th>
                  <th>Occupancy</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => {
                  const total = event.seatSummary?.totalSeats ?? event.totalSeats ?? 0;
                  const booked = event.seatSummary?.bookedSeats ?? 0;
                  const avail = event.seatSummary?.availableSeats ?? 0;
                  const held = event.seatSummary?.heldSeats ?? 0;
                  const pct = total > 0 ? Math.round((booked / total) * 100) : 0;

                  return (
                    <tr key={event._id}>
                      <td>
                        <strong>{event.title}</strong>
                        {event.featured && (
                          <span className="badge badge-orange" style={{ marginLeft: 8 }}>
                            Featured
                          </span>
                        )}
                      </td>
                      <td>
                        <span className="badge badge-purple">{event.category}</span>
                      </td>
                      <td>
                        <div>{formatEventDate(event.date)} &bull; {event.startTime}</div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                          {event.venue}
                        </div>
                      </td>
                      <td>{formatCurrency(event.price)}</td>
                      <td>
                        <div>
                          <strong>{pct}%</strong> ({booked}/{total} booked)
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          {avail} avail &bull; {held} held
                        </div>
                      </td>
                      <td>
                        <span className="badge badge-teal">{event.status}</span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => openEditModal(event)}
                            title="Edit event"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-sm"
                            onClick={() => handleDeleteEvent(event)}
                            title="Delete event"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : bookings.length === 0 ? (
        <EmptyState
          title="No bookings found"
          description="Customer seat reservations will appear here once booked."
        />
      ) : (
        <div className="card table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Customer</th>
                <th>Event</th>
                <th>Seats</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((booking) => (
                <tr key={booking._id}>
                  <td>
                    <strong>{booking.bookingReference}</strong>
                  </td>
                  <td>
                    <div>{booking.userId?.name || 'Customer'}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {booking.userId?.email}
                    </div>
                  </td>
                  <td>{booking.eventId?.title || 'Event'}</td>
                  <td>
                    {(booking.seats || []).map((s) => s.seatNumber).join(', ')}
                  </td>
                  <td>
                    <strong>{formatCurrency(booking.totalAmount)}</strong>
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        booking.status === 'confirmed' ? 'badge-green' : 'badge-red'
                      }`}
                    >
                      {booking.status}
                    </span>
                  </td>
                  <td>
                    {booking.status === 'confirmed' && (
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        onClick={() => handleAdminCancelBooking(booking)}
                      >
                        Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Event editor">
          <div className="modal-card">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 18,
              }}
            >
              <h2>{editingEventId ? 'Edit Event' : 'Create New Event'}</h2>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <ErrorBanner message={formError} />

              <div className="form-group">
                <label className="form-label">Event Title</label>
                <input
                  type="text"
                  className="form-input"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Description</label>
                <textarea
                  rows={3}
                  className="form-textarea"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Category</label>
                  <select
                    className="form-select"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    {EVENT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Status</label>
                  <select
                    className="form-select"
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                  >
                    <option value="upcoming">upcoming</option>
                    <option value="ongoing">ongoing</option>
                    <option value="completed">completed</option>
                    <option value="cancelled">cancelled</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Venue</label>
                  <input
                    type="text"
                    className="form-input"
                    value={form.venue}
                    onChange={(e) => setForm({ ...form, venue: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Address</label>
                  <input
                    type="text"
                    className="form-input"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Date</label>
                  <input
                    type="date"
                    className="form-input"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Start Time</label>
                  <input
                    type="time"
                    className="form-input"
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Base Price ($)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="form-input"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Image URL</label>
                <input
                  type="url"
                  className="form-input"
                  value={form.image}
                  onChange={(e) => setForm({ ...form, image: e.target.value })}
                  required
                />
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={form.featured}
                  onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                />
                Feature this event on Home Page
              </label>

              <div
                style={{
                  background: 'var(--bg-muted)',
                  padding: 14,
                  borderRadius: 'var(--radius-md)',
                }}
              >
                <strong style={{ display: 'block', marginBottom: 10 }}>
                  Seat Layout &amp; Category Pricing ({Number(form.rows) * Number(form.seatsPerRow)} seats)
                </strong>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                  <div className="form-group">
                    <label className="form-label">Rows</label>
                    <input
                      type="number"
                      min="1"
                      max="26"
                      className="form-input"
                      value={form.rows}
                      onChange={(e) => setForm({ ...form, rows: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Seats/Row</label>
                    <input
                      type="number"
                      min="1"
                      max="30"
                      className="form-input"
                      value={form.seatsPerRow}
                      onChange={(e) => setForm({ ...form, seatsPerRow: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">VIP Rows</label>
                    <input
                      type="number"
                      min="0"
                      max="26"
                      className="form-input"
                      value={form.vipRows}
                      onChange={(e) => setForm({ ...form, vipRows: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Premium Rows</label>
                    <input
                      type="number"
                      min="0"
                      max="26"
                      className="form-input"
                      value={form.premiumRows}
                      onChange={(e) => setForm({ ...form, premiumRows: e.target.value })}
                    />
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr 1fr 1.2fr',
                    gap: 10,
                    marginTop: 10,
                  }}
                >
                  <div className="form-group">
                    <label className="form-label">VIP Price</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="1.5x"
                      className="form-input"
                      value={form.vipPrice}
                      onChange={(e) => setForm({ ...form, vipPrice: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Premium Price</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="1.25x"
                      className="form-input"
                      value={form.premiumPrice}
                      onChange={(e) => setForm({ ...form, premiumPrice: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Standard Price</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="1x"
                      className="form-input"
                      value={form.standardPrice}
                      onChange={(e) => setForm({ ...form, standardPrice: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Stage Label</label>
                    <input
                      type="text"
                      className="form-input"
                      value={form.screenLabel}
                      onChange={(e) => setForm({ ...form, screenLabel: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                <button type="button" className="btn btn-outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : editingEventId ? 'Save Changes' : 'Create Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

