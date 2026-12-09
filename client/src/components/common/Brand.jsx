import { CalendarRange } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Brand({ to = '/', light = false }) {
  return (
    <Link className={`brand${light ? ' brand-light' : ''}`} to={to}>
      <span className="brand-mark"><CalendarRange size={21} aria-hidden="true" /></span>
      <span>EventFlow</span>
    </Link>
  );
}
