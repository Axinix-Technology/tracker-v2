import { useLocation } from 'react-router-dom';
import { useNavigationDirection } from '../../context/navigationContext';

export default function PageTransition({ children }) {
  const location = useLocation();
  const { direction } = useNavigationDirection();

  const animClass =
    direction === 'forward'
      ? 'page-enter-forward'
      : direction === 'backward'
        ? 'page-enter-backward'
        : 'page-enter-fade';

  return (
    <div key={location.pathname} className={`${animClass} flex-1 min-h-0 min-w-0 flex flex-col`}>
      {children}
    </div>
  );
}
