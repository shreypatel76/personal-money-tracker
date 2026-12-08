import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from './useMotionPreference';

interface PageTransitionProps {
  currentKey: string;
  tabOrder?: string[];
  children: React.ReactNode;
  className?: string;
}

/**
 * Direction-aware page transition for routes and tabs.
 * On mobile viewports (<768px), applies push/pop slide transitions based on tab index.
 * On desktop, applies a subtle iOS scale & fade transition.
 */
export const PageTransition: React.FC<PageTransitionProps> = ({
  currentKey,
  tabOrder = [],
  children,
  className = '',
}) => {
  const isReduced = useReducedMotion();
  const prevKeyRef = useRef(currentKey);
  const [animClass, setAnimClass] = useState('animate-page-fade');

  useEffect(() => {
    if (isReduced) {
      setAnimClass('');
      prevKeyRef.current = currentKey;
      return;
    }

    const prevKey = prevKeyRef.current;
    if (prevKey !== currentKey) {
      const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;

      if (isMobile && tabOrder.length > 0) {
        const prevIdx = tabOrder.indexOf(prevKey);
        const currIdx = tabOrder.indexOf(currentKey);

        if (prevIdx !== -1 && currIdx !== -1) {
          setAnimClass(currIdx > prevIdx ? 'animate-page-push' : 'animate-page-pop');
        } else {
          setAnimClass('animate-page-fade');
        }
      } else {
        setAnimClass('animate-page-fade');
      }

      prevKeyRef.current = currentKey;
    }
  }, [currentKey, tabOrder, isReduced]);

  return (
    <div key={currentKey} className={`w-full ${animClass} ${className} motion-gpu`}>
      {children}
    </div>
  );
};
