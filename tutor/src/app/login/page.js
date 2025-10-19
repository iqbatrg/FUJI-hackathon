'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback } from 'react';

export default function LoginPage() {
  const googleAuthUrl = process.env.NEXT_PUBLIC_GOOGLE_OAUTH_URL; // optional future backend URL

  const handleGoogleSignIn = useCallback(() => {
    if (googleAuthUrl) {
      window.location.href = googleAuthUrl;
    } else {
      alert('Google sign-in is not wired yet. Set NEXT_PUBLIC_GOOGLE_OAUTH_URL to enable redirect.');
    }
  }, [googleAuthUrl]);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-gradient-to-br from-indigo-50 to-purple-50 flex items-center justify-center px-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-gray-200 p-6 sm:p-8">
        <div className="text-center mb-6">
          <div className="mx-auto mb-3 w-12 h-12 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 flex items-center justify-center text-white shadow-md">
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Welcome back</h1>
          <p className="text-sm text-gray-500 mt-1">Sign in to continue to your StudyAI workspace</p>
        </div>

        <button
          onClick={handleGoogleSignIn}
          className="w-full inline-flex items-center justify-center space-x-3 border border-gray-300 hover:border-gray-400 bg-white hover:bg-gray-50 text-gray-800 font-medium rounded-lg px-4 py-3 transition-colors shadow-sm"
        >
          <GoogleIcon />
          <span>Continue with Google</span>
        </button>

        <div className="mt-6 text-center text-xs text-gray-500">
          By continuing you agree to our{' '}
          <Link href="#" className="text-indigo-600 hover:underline">Terms</Link>{' '}and{' '}
          <Link href="#" className="text-indigo-600 hover:underline">Privacy Policy</Link>.
        </div>

        <div className="mt-4 text-center text-sm text-gray-600">
          <span>Don&apos;t have access yet?</span>{' '}
          <Link href="/" className="text-indigo-600 hover:underline font-medium">Go back home</Link>
        </div>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="w-5 h-5">
      <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.6 3.7-5.4 3.7-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3 14.6 2 12 2 6.9 2 2.9 6 2.9 11s4 9 9.1 9c5.3 0 8.8-3.7 8.8-8.9 0-.6-.1-1-.1-1.3H12z"/>
    </svg>
  );
}
