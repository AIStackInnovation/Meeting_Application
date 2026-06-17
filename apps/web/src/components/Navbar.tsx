// ============================================================
// AVI Meet — Navbar Component
// Top navigation bar with app branding
// ============================================================

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { APP_NAME } from '../utils/constants';
import { useAuth } from './AuthContext';
import AuthModal from './AuthModal';
import Button from './Button';
import logo from '../assets/logo.svg';

export default function Navbar() {
  const navigate = useNavigate();
  const { user, logOut } = useAuth();
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  return (
    <>
      <nav className="sticky top-0 z-40 w-full border-b border-white/5 bg-navy-950/80 backdrop-blur-xl">
        <div className="w-full px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo / Brand */}
            <button
              onClick={() => navigate('/')}
              className="flex items-center justify-center h-14"
              id="nav-logo"
            >
              <img
                src={logo}
                alt={APP_NAME}
                className="h-11 md:h-12 w-auto object-contain transition-all duration-300"
              />
            </button>

            {/* Right side - User Profile & Actions */}
            <div className="flex items-center gap-4">
              {user ? (
                <div className="flex items-center gap-4">
                  <div className="hidden sm:flex flex-col text-right">
                    <span className="text-sm font-medium text-white">{user.displayName || 'User'}</span>
                    <span className="text-xs text-gray-500 font-mono">{user.email}</span>
                  </div>
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center font-bold text-sm text-white">
                    {(user.displayName || user.email || '?').charAt(0).toUpperCase()}
                  </div>
                  <button
                    onClick={() => logOut()}
                    className="text-xs font-semibold text-gray-400 hover:text-red-400 transition-colors"
                  >
                    Sign Out
                  </button>
                </div>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsAuthOpen(true)}
                  id="nav-signin-btn"
                >
                  Sign In
                </Button>
              )}
            </div>
          </div>
        </div>
      </nav>

      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
    </>
  );
}
