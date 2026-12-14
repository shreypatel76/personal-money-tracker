import React, { useMemo } from 'react';
import { buildQRCodePathData } from '../utils/qrCode';

interface QrCodeSvgProps {
  value: string;
  size?: number;
  fgColor?: string;
  bgColor?: string;
  className?: string;
}

/** Declarative React SVG QR renderer without dangerouslySetInnerHTML. */
export const QrCodeSvg: React.FC<QrCodeSvgProps> = ({
  value,
  size = 220,
  fgColor = '#000000',
  bgColor = '#FFFFFF',
  className,
}) => {
  const built = useMemo(() => buildQRCodePathData(value, size), [value, size]);

  if (!built) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${size} ${size}`}
        width={size}
        height={size}
        className={className}
      >
        <rect width="100%" height="100%" fill={bgColor} />
        <text x="50%" y="50%" textAnchor="middle" fill={fgColor} fontSize="12" fontFamily="sans-serif">
          QR Error
        </text>
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${size} ${size}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect width="100%" height="100%" fill={bgColor} rx={8} />
      <path d={built.pathD} fill={fgColor} />
    </svg>
  );
};
