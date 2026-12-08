import React from 'react';
import { useReducedMotion } from './useMotionPreference';

interface SkeletonProps {
  className?: string;
  width?: string | number;
  height?: string | number;
  rounded?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
}

/**
 * Shimmering skeleton placeholder with hardware-accelerated gradient sweep.
 */
export const Skeleton: React.FC<SkeletonProps> = ({
  className = '',
  width,
  height,
  rounded = 'lg',
}) => {
  const isReduced = useReducedMotion();

  const radiusClass = {
    sm: 'rounded-[8px]',
    md: 'rounded-[12px]',
    lg: 'rounded-[16px]',
    xl: 'rounded-[20px]',
    full: 'rounded-full',
  }[rounded];

  const style: React.CSSProperties = {
    width: width !== undefined ? (typeof width === 'number' ? `${width}px` : width) : undefined,
    height: height !== undefined ? (typeof height === 'number' ? `${height}px` : height) : undefined,
  };

  return (
    <div
      style={style}
      className={`relative overflow-hidden bg-black/5 dark:bg-white/5 ${radiusClass} ${className}`}
      aria-hidden="true"
    >
      {!isReduced && (
        <div
          className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 dark:via-white/10 to-transparent animate-shimmer"
          style={{ transform: 'translateX(-100%)' }}
        />
      )}
    </div>
  );
};
