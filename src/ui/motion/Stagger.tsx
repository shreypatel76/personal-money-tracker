import React from 'react';
import { useReducedMotion } from './useMotionPreference';

interface StaggerProps {
  children: React.ReactNode;
  className?: string;
}

interface StaggerItemProps {
  index: number;
  children: React.ReactNode;
  className?: string;
}

/**
 * Container that orchestrates staggered entrances of children.
 */
export const Stagger: React.FC<StaggerProps> = ({ children, className = '' }) => {
  return <div className={className}>{children}</div>;
};

/**
 * Individual item inside a Stagger container with capped delay (max 240ms).
 */
export const StaggerItem: React.FC<StaggerItemProps> = ({
  index,
  children,
  className = '',
}) => {
  const isReduced = useReducedMotion();
  const cappedIndex = Math.min(index, 5);

  const style: React.CSSProperties = isReduced
    ? {}
    : ({
        '--stagger-idx': cappedIndex,
      } as React.CSSProperties);

  return (
    <div
      style={style}
      className={`${isReduced ? '' : 'stagger-item animate-fade-up'} ${className}`}
    >
      {children}
    </div>
  );
};
