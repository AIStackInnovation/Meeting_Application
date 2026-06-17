// ============================================================
// AVI Meet — Meeting Controls Component
// Custom control bar for mute, camera, screen share, leave
// Used alongside or instead of LiveKit's built-in ControlBar
// ============================================================

import React from 'react';

interface MeetingControlsProps {
  isMuted: boolean;
  isCameraOff: boolean;
  isScreenSharing: boolean;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onToggleScreenShare: () => void;
  onLeave: () => void;
}

function ControlButton({
  active,
  danger,
  onClick,
  label,
  children,
  id,
}: {
  active?: boolean;
  danger?: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
  id: string;
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      id={id}
      className={`
        relative group flex items-center justify-center
        w-12 h-12 rounded-full
        transition-all duration-200 ease-out
        focus:outline-none focus:ring-2 focus:ring-cyan-400/50
        ${danger
          ? 'bg-red-600 hover:bg-red-500 text-white'
          : active
            ? 'bg-navy-700 hover:bg-navy-600 text-white'
            : 'bg-red-600/80 hover:bg-red-500 text-white'
        }
      `}
    >
      {children}
      <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 text-xs text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
        {label}
      </span>
    </button>
  );
}

export default function MeetingControls({
  isMuted,
  isCameraOff,
  isScreenSharing,
  onToggleMute,
  onToggleCamera,
  onToggleScreenShare,
  onLeave,
}: MeetingControlsProps) {
  return (
    <div className="flex items-center justify-center gap-4 py-4">
      {/* Microphone toggle */}
      <ControlButton
        active={!isMuted}
        onClick={onToggleMute}
        label={isMuted ? 'Unmute' : 'Mute'}
        id="ctrl-mic"
      >
        {isMuted ? (
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
          </svg>
        ) : (
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
          </svg>
        )}
      </ControlButton>

      {/* Camera toggle */}
      <ControlButton
        active={!isCameraOff}
        onClick={onToggleCamera}
        label={isCameraOff ? 'Turn on camera' : 'Turn off camera'}
        id="ctrl-camera"
      >
        {isCameraOff ? (
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728L5.636 5.636m12.728 12.728A9 9 0 015.636 5.636" />
          </svg>
        ) : (
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
        )}
      </ControlButton>

      {/* Screen share toggle */}
      <ControlButton
        active={isScreenSharing}
        onClick={onToggleScreenShare}
        label={isScreenSharing ? 'Stop sharing' : 'Share screen'}
        id="ctrl-screen"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
        </svg>
      </ControlButton>

      {/* Leave meeting */}
      <ControlButton
        danger
        onClick={onLeave}
        label="Leave meeting"
        id="ctrl-leave"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 8l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M5 3a2 2 0 00-2 2v1c0 8.284 6.716 15 15 15h1a2 2 0 002-2v-3.28a1 1 0 00-.684-.948l-4.493-1.498a1 1 0 00-1.21.502l-1.13 2.257a11.042 11.042 0 01-5.516-5.517l2.257-1.128a1 1 0 00.502-1.21L9.228 3.683A1 1 0 008.279 3H5z" />
        </svg>
      </ControlButton>
    </div>
  );
}
