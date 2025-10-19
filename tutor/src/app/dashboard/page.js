'use client';

import { useState } from 'react';
import Link from 'next/link';

export default function Dashboard() {
  const [stats] = useState({
    totalFiles: 12,
    hoursStudied: 24.5,
    questionsAsked: 47,
    topicsLearned: 8
  });

  const [recentFiles] = useState([
    { id: 1, name: 'Math Homework Ch5.pdf', date: '2 hours ago', pages: 8, status: 'completed' },
    { id: 2, name: 'Physics Notes.pdf', date: 'Yesterday', pages: 15, status: 'in-progress' },
    { id: 3, name: 'Chemistry Lab Report.pdf', date: '2 days ago', pages: 6, status: 'completed' },
    { id: 4, name: 'History Essay Draft.pdf', date: '3 days ago', pages: 10, status: 'in-progress' },
  ]);

  const [recentActivity] = useState([
    { id: 1, action: 'Uploaded', item: 'Math Homework Ch5.pdf', time: '2 hours ago', icon: '📤' },
    { id: 2, action: 'Asked question', item: 'How to solve quadratic equations?', time: '3 hours ago', icon: '💬' },
    { id: 3, action: 'Completed', item: 'Chemistry Lab Report.pdf', time: 'Yesterday', icon: '✅' },
    { id: 4, action: 'Started chat', item: 'Physics concepts discussion', time: 'Yesterday', icon: '🤖' },
  ]);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
              <p className="text-gray-600 mt-1">Welcome back! Here&apos;s your learning overview.</p>
            </div>
            <Link href="/">
              <button className="px-4 py-2 text-gray-600 hover:text-gray-900 transition-colors">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                </svg>
              </button>
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100 hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-2">
              <div className="text-3xl">📚</div>
              <div className="text-2xl font-bold text-indigo-600">{stats.totalFiles}</div>
            </div>
            <h3 className="text-gray-600 text-sm font-medium">Total Files</h3>
            <p className="text-xs text-gray-400 mt-1">PDFs uploaded</p>
          </div>

          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100 hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-2">
              <div className="text-3xl">⏱️</div>
              <div className="text-2xl font-bold text-green-600">{stats.hoursStudied}</div>
            </div>
            <h3 className="text-gray-600 text-sm font-medium">Hours Studied</h3>
            <p className="text-xs text-gray-400 mt-1">This week</p>
          </div>

          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100 hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-2">
              <div className="text-3xl">💡</div>
              <div className="text-2xl font-bold text-purple-600">{stats.questionsAsked}</div>
            </div>
            <h3 className="text-gray-600 text-sm font-medium">Questions Asked</h3>
            <p className="text-xs text-gray-400 mt-1">To AI tutor</p>
          </div>

          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100 hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-2">
              <div className="text-3xl">🎯</div>
              <div className="text-2xl font-bold text-orange-600">{stats.topicsLearned}</div>
            </div>
            <h3 className="text-gray-600 text-sm font-medium">Topics Learned</h3>
            <p className="text-xs text-gray-400 mt-1">This month</p>
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Recent Files */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-xl shadow-sm border border-gray-100">
              <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                <h2 className="text-xl font-bold text-gray-900">Recent Files</h2>
                <Link href="/work">
                  <button className="text-sm text-indigo-600 hover:text-indigo-700 font-medium">
                    View All →
                  </button>
                </Link>
              </div>
              <div className="p-6">
                <div className="space-y-4">
                  {recentFiles.map((file) => (
                    <div key={file.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
                      <div className="flex items-center space-x-4">
                        <div className="bg-red-100 p-3 rounded-lg">
                          <svg className="w-6 h-6 text-red-600" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M14,2H6A2,2 0 0,0 4,4V20A2,2 0 0,0 6,22H18A2,2 0 0,0 20,20V8L14,2M18,20H6V4H13V9H18V20Z" />
                          </svg>
                        </div>
                        <div>
                          <h3 className="font-semibold text-gray-900">{file.name}</h3>
                          <p className="text-sm text-gray-500">{file.pages} pages • {file.date}</p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-3">
                        <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                          file.status === 'completed' 
                            ? 'bg-green-100 text-green-700' 
                            : 'bg-yellow-100 text-yellow-700'
                        }`}>
                          {file.status === 'completed' ? '✓ Done' : '⏳ In Progress'}
                        </span>
                        <Link href="/work">
                          <button className="p-2 hover:bg-gray-200 rounded-lg transition-colors">
                            <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                            </svg>
                          </button>
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Recent Activity */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-xl shadow-sm border border-gray-100">
              <div className="px-6 py-4 border-b border-gray-100">
                <h2 className="text-xl font-bold text-gray-900">Recent Activity</h2>
              </div>
              <div className="p-6">
                <div className="space-y-4">
                  {recentActivity.map((activity) => (
                    <div key={activity.id} className="flex items-start space-x-3">
                      <div className="flex-shrink-0 text-2xl">{activity.icon}</div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900">{activity.action}</p>
                        <p className="text-sm text-gray-600 truncate">{activity.item}</p>
                        <p className="text-xs text-gray-400 mt-1">{activity.time}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl shadow-lg p-6 mt-6 text-white">
              <h3 className="text-lg font-bold mb-4">Quick Actions</h3>
              <div className="space-y-3">
                <Link href="/work">
                  <button className="w-full bg-white bg-opacity-20 hover:bg-opacity-30 backdrop-blur-sm rounded-lg px-4 py-3 text-left transition-all">
                    <div className="flex items-center space-x-3">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                      </svg>
                      <span className="font-medium">Upload PDF</span>
                    </div>
                  </button>
                </Link>
                <Link href="/tutor">
                  <button className="w-full bg-white bg-opacity-20 hover:bg-opacity-30 backdrop-blur-sm rounded-lg px-4 py-3 text-left transition-all">
                    <div className="flex items-center space-x-3">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                      </svg>
                      <span className="font-medium">Ask AI Tutor</span>
                    </div>
                  </button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
