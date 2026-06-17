// ============================================================
// AVI Meet — Card Component
// Glassmorphism card with optional glow effect
// ============================================================

import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  glow?: boolean;
}

export default function Card({ children, className = '', glow = false }: CardProps) {
  return (
    <div
      className={`
        glass-card p-6
        ${glow ? 'animate-pulse-glow' : ''}
        ${className}
      `}
    >
      {children}
    </div>
  );
}
