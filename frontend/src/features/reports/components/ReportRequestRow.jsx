import { CalendarDays, ImageOff, MapPin, UserRound } from 'lucide-react';
import { StatusBadge } from '../../../components/StatusBadge.jsx';
import { formatDate, resolveAssetUrl, truncate } from '../../../utils/format.js';

export function ReportRequestRow({ request }) {
  const items =
    request.items?.length > 0
      ? request.items
      : [{ quantity: request.quantity, description: request.description }];
  const first = items[0];
  const extraItems = items.length - 1;
  const photo = resolveAssetUrl(request.photos?.[0] ?? request.photoUrl);
  return (
    <li className="report-row">
      <a className="report-thumb" href={photo} target="_blank" rel="noreferrer" aria-label={`Ver foto de la solicitud ${request.id}`}>
        {photo ? <img src={photo} alt="" loading="lazy" /> : <ImageOff size={18} />}
      </a>
      <div className="report-row-body">
        <div className="report-row-top">
          <span className="request-id">#{request.id}</span>
          <StatusBadge status={request.status} short />
        </div>
        <p className="report-row-title">
          <strong>{first.quantity}×</strong> {truncate(first.description, 110)}
          {extraItems > 0 ? (
            <span className="report-row-more">
              {' '}
              +{extraItems} {extraItems === 1 ? 'producto' : 'productos'}
            </span>
          ) : null}
        </p>
        <div className="report-row-meta">
          <span>
            <MapPin size={13} aria-hidden="true" /> {request.areaName}
          </span>
          <span>
            <UserRound size={13} aria-hidden="true" /> {request.requesterName}
          </span>
          <span>
            <CalendarDays size={13} aria-hidden="true" /> {formatDate(request.requestDate)}
          </span>
        </div>
      </div>
    </li>
  );
}
