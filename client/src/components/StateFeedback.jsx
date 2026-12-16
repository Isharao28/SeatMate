import { AlertCircle, CalendarX2, Loader2, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';

export const LoadingSpinner = ({ message = 'Loading...' }) => (
  <div className="card feedback-box" role="status" aria-live="polite">
    <Loader2 size={32} className="spin" color="#6d28d9" />
    <p style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>{message}</p>
  </div>
);

export const ErrorBanner = ({ message, onRetry }) => {
  if (!message) return null;
  return (
    <div className="alert alert-error" role="alert">
      <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
      <div style={{ flex: 1 }}>
        <p>{message}</p>
      </div>
      {onRetry && (
        <button type="button" className="btn btn-sm btn-outline" onClick={onRetry}>
          <RefreshCw size={14} />
          Retry
        </button>
      )}
    </div>
  );
};

export const EmptyState = ({
  icon: Icon = CalendarX2,
  title = 'Nothing found',
  description = 'Try adjusting your search or filter criteria.',
  actionLabel,
  actionTo,
  onAction,
}) => (
  <div className="card feedback-box">
    <div
      style={{
        width: 54,
        height: 54,
        borderRadius: '16px',
        background: 'var(--purple-50)',
        color: 'var(--purple-600)',
        display: 'grid',
        placeItems: 'center',
      }}
    >
      <Icon size={26} />
    </div>
    <h3>{title}</h3>
    <p style={{ color: 'var(--text-secondary)', maxWidth: 420 }}>{description}</p>
    {actionLabel && actionTo && (
      <Link to={actionTo} className="btn btn-primary btn-sm">
        {actionLabel}
      </Link>
    )}
    {actionLabel && onAction && (
      <button type="button" className="btn btn-primary btn-sm" onClick={onAction}>
        {actionLabel}
      </button>
    )}
  </div>
);

