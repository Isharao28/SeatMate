import { Link } from 'react-router-dom';
import { Calendar, Clock, MapPin, Sparkles, Ticket } from 'lucide-react';
import { formatCurrency, formatEventDate } from '../utils/formatters';

export const EventCard = ({ event }) => {
  const available = event.seatSummary?.availableSeats ?? event.totalSeats ?? 0;
  const total = event.seatSummary?.totalSeats ?? event.totalSeats ?? 0;
  const isSoldOut = available === 0;

  return (
    <article className="card event-card">
      <Link to={`/events/${event._id}`} className="event-card-media">
        <img
          src={event.image}
          alt={event.title}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        <div className="event-card-badges">
          <span className="badge badge-purple">{event.category}</span>
          {event.featured && (
            <span className="badge badge-orange">
              <Sparkles size={12} />
              Featured
            </span>
          )}
        </div>
      </Link>

      <div className="event-card-body">
        <Link to={`/events/${event._id}`}>
          <h3 className="event-card-title">{event.title}</h3>
        </Link>

        <div className="event-meta-row">
          <Calendar size={15} color="#6d28d9" />
          <span>{formatEventDate(event.date)}</span>
          <Clock size={15} color="#0d9488" style={{ marginLeft: 6 }} />
          <span>{event.startTime}</span>
        </div>

        <div className="event-meta-row">
          <MapPin size={15} color="#ea580c" />
          <span>{event.venue}</span>
        </div>

        <div className="event-meta-row">
          <Ticket size={15} color={isSoldOut ? '#dc2626' : '#16a34a'} />
          <span
            style={{
              fontWeight: 600,
              color: isSoldOut ? '#dc2626' : '#15803d',
            }}
          >
            {isSoldOut ? 'Sold Out' : `${available} of ${total} seats available`}
          </span>
        </div>

        <div className="event-card-footer">
          <div className="event-price">
            {formatCurrency(event.price)} <span>onwards</span>
          </div>
          <Link to={`/events/${event._id}`} className="btn btn-primary btn-sm">
            View Details
          </Link>
        </div>
      </div>
    </article>
  );
};

