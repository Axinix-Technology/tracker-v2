import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const NavigationContext = createContext({
  direction: 'lateral',
  markBackNavigation: () => {},
});

export function NavigationProvider({ children }) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const [direction, setDirection] = useState('lateral');
  const prevSegmentsRef = useRef(location.pathname.split('/').filter(Boolean).length);
  const forcedBackRef = useRef(false);

  const markBackNavigation = () => {
    forcedBackRef.current = true;
  };

  useEffect(() => {
    const currSegments = location.pathname.split('/').filter(Boolean).length;
    const prevSegments = prevSegmentsRef.current;

    if (forcedBackRef.current || navigationType === 'POP' || currSegments < prevSegments) {
      setDirection('backward');
      forcedBackRef.current = false;
    } else if (
      currSegments > prevSegments ||
      location.pathname.includes('/form') ||
      location.pathname.includes('/create') ||
      location.pathname.includes('/new')
    ) {
      setDirection('forward');
    } else {
      setDirection('lateral');
    }

    prevSegmentsRef.current = currSegments;
  }, [location.pathname, navigationType]);

  return (
    <NavigationContext.Provider value={{ direction, markBackNavigation }}>
      {children}
    </NavigationContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useNavigationDirection() {
  return useContext(NavigationContext);
}
