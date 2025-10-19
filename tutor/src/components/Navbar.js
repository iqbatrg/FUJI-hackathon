'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useEffect, useState, useCallback } from 'react';

export default function Navbar() {
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(null); // null = loading/unknown
  const [voiceBusy, setVoiceBusy] = useState(false);
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

  const navLinks = [
    { href: '/', label: 'Home' },
    { href: '/work', label: 'Workspace' },
  ];

  const isActive = (path) => pathname === path;

  // Load current voice state on mount
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`${apiUrl}/api/voice`, { method: 'GET' });
        const data = await res.json();
        if (!cancelled) setVoiceEnabled(!!data?.voice_enabled);
      } catch (e) {
        if (!cancelled) setVoiceEnabled(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [apiUrl]);

  // Toggle handler
  const setVoice = useCallback(async (enabled) => {
    try {
      setVoiceBusy(true);
      setVoiceEnabled(enabled);
      const res = await fetch(`${apiUrl}/api/voice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voice_enabled: enabled })
      });
      if (!res.ok) throw new Error('Failed to update voice state');
      const data = await res.json();
      setVoiceEnabled(!!data?.voice_enabled);
    } catch (e) {
      // revert on failure
      setVoiceEnabled((prev) => !prev);
      console.error('Voice toggle failed:', e);
    } finally {
      setVoiceBusy(false);
    }
  }, [apiUrl]);

  const VoiceToggle = () => (
    <div className="flex items-center space-x-2">
      <span className="text-sm text-gray-600">Voice</span>
      <button
        onClick={() => voiceEnabled !== null && !voiceBusy && setVoice(!voiceEnabled)}
        disabled={voiceEnabled === null || voiceBusy}
        aria-pressed={!!voiceEnabled}
        aria-label="Toggle voice assistant"
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-400 ${
          voiceEnabled ? 'bg-green-500' : 'bg-gray-300'
        } ${voiceBusy ? 'opacity-60 cursor-not-allowed' : 'hover:brightness-95'}`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
            voiceEnabled ? 'translate-x-5' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );

  return (
    <nav className="sticky top-0 z-50 bg-white border-b border-gray-200 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo/Brand */}
          <Link href="/" className="flex items-center space-x-2">
            <div className="relative w-10 h-10">
              <Image
                src="/favicon.ico"
                alt="FujiVoice Logo"
                width={100}
                height={100}
                className="object-contain"
              />
            </div>
            <span className="text-xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
              FujiVoice
            </span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center space-x-1">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  isActive(link.href)
                    ? 'bg-indigo-50 text-indigo-600'
                    : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                }`}
              >
                {link.label}
              </Link>
            ))}
          </div>

          {/* Right side actions */}
          <div className="hidden md:flex items-center space-x-4">
            <VoiceToggle />
            <Link href="/login" className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors">
              Sign In
            </Link>
            <Link href="/login" className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition-colors shadow-sm">
              Get Started
            </Link>
          </div>

          {/* Mobile menu button */}
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="md:hidden p-2 rounded-lg text-gray-600 hover:bg-gray-100 transition-colors"
          >
            {isMobileMenuOpen ? (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {isMobileMenuOpen && (
        <div className="md:hidden border-t border-gray-200 bg-white">
          <div className="px-4 py-3 space-y-1">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setIsMobileMenuOpen(false)}
                className={`block px-4 py-3 rounded-lg text-base font-medium transition-colors ${
                  isActive(link.href)
                    ? 'bg-indigo-50 text-indigo-600'
                    : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                }`}
              >
                {link.label}
              </Link>
            ))}
            <div className="pt-4 space-y-3 border-t border-gray-200">
              <div className="flex items-center justify-between px-1">
                <span className="text-sm text-gray-600">Voice</span>
                {/* Mobile toggle */}
                <button
                  onClick={() => voiceEnabled !== null && !voiceBusy && setVoice(!voiceEnabled)}
                  disabled={voiceEnabled === null || voiceBusy}
                  aria-pressed={!!voiceEnabled}
                  aria-label="Toggle voice assistant"
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-400 ${
                    voiceEnabled ? 'bg-green-500' : 'bg-gray-300'
                  } ${voiceBusy ? 'opacity-60 cursor-not-allowed' : 'hover:brightness-95'}`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      voiceEnabled ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
              <Link href="/login" onClick={() => setIsMobileMenuOpen(false)} className="w-full block px-4 py-3 text-base font-medium text-gray-600 hover:text-gray-900 text-left rounded-lg hover:bg-gray-100 transition-colors">
                Sign In
              </Link>
              <Link href="/login" onClick={() => setIsMobileMenuOpen(false)} className="w-full block px-4 py-3 bg-indigo-600 hover:bg-indigo-700 text-white text-base font-medium rounded-lg transition-colors shadow-sm text-center">
                Get Started
              </Link>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
