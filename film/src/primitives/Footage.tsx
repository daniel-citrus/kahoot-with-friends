import React from 'react';
import { AbsoluteFill, OffthreadVideo, staticFile } from 'remotion';

type Props = {
  src: string;
  /** Inset frame fraction (0–0.2) */
  pad?: number;
};

export const Footage: React.FC<Props> = ({ src, pad = 0.04 }) => {
  const inset = `${pad * 100}%`;
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <div
        style={{
          position: 'absolute',
          inset,
          borderRadius: 12,
          overflow: 'hidden',
          boxShadow: '0 24px 80px rgba(0,0,0,0.45)',
        }}
      >
        <OffthreadVideo
          src={staticFile(src)}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      </div>
    </AbsoluteFill>
  );
};