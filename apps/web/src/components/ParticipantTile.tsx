// ============================================================
// AVI Meet — Participant Tile Component
// Displays a single participant's video or avatar placeholder
// ============================================================

import React from 'react';

interface ParticipantTileProps {
  name: string;
  isLocal?: boolean;
  isMuted?: boolean;
  isCameraOff?: boolean;
}

export default function ParticipantTile({
  name,
  isLocal = false,
  isMuted = false,
  isCameraOff = false,
}: ParticipantTileProps) {
  const initials = name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .substring(0, 2);

  return (
    <div className="relative glass-card overflow-hidden aspect-video flex items-center justify-center min-h-[180px]">
      {/* Avatar / Video placeholder */}
      {isCameraOff ? (
        <div className="flex flex-col items-center gap-3">
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-2xl font-bold">
            {initials}
          </div>
          <span className="text-sm text-gray-400">{name}</span>
        </div>
      ) : (
        <div className="w-full h-full bg-navy-800 flex items-center justify-center">
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-2xl font-bold">
            {initials}
          </div>
        </div>
      )}

      {/* Name badge */}
      <div className="absolute bottom-2 left-2 flex items-center gap-2 bg-navy-950/70 backdrop-blur-sm rounded-lg px-3 py-1.5">
        <span className="text-sm font-medium text-white">
          {name} {isLocal && '(You)'}
        </span>
        {isMuted && (
          <svg className="w-3.5 h-3.5 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
          </svg>
        )}
      </div>

      {/* Local badge */}
      {isLocal && (
        <div className="absolute top-2 right-2 bg-cyan-500/20 text-cyan-400 text-xs font-medium px-2 py-1 rounded-md">
          You
        </div>
      )}
    </div>
  );
}
