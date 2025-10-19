import Link from "next/link";

export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex flex-col items-center justify-center p-8">
      <div className="text-center max-w-4xl mx-auto">
        {/* Header */}
        <h1 className="text-5xl font-bold text-gray-800 mb-6">
          Welcome to <span className="text-indigo-600">TutorApp</span>
        </h1>
        
        <p className="text-xl text-gray-600 mb-8 leading-relaxed">
          Your personalized learning companion. Connect with expert tutors and 
          accelerate your academic journey.
        </p>

        {/* Feature Cards */}
        <div className="grid md:grid-cols-3 gap-6 mb-10">
          <Link href="/tutor" className="block">
            <div className="bg-white rounded-lg p-6 shadow-lg hover:shadow-xl transition-shadow cursor-pointer group">
              <div className="text-3xl mb-4">🤖</div>
              <h3 className="text-lg font-semibold text-gray-800 mb-2 group-hover:text-indigo-600 transition-colors">AI Tutor</h3>
              <p className="text-gray-600">Get instant help with homework and learn new concepts</p>
            </div>
          </Link>
          
          <Link href="/work" className="block">
            <div className="bg-white rounded-lg p-6 shadow-lg hover:shadow-xl transition-shadow cursor-pointer group">
              <div className="text-3xl mb-4">📄</div>
              <h3 className="text-lg font-semibold text-gray-800 mb-2 group-hover:text-indigo-600 transition-colors">Homework</h3>
              <p className="text-gray-600">Upload and review your homework assignments with PDF support</p>
            </div>
          </Link>
          
          <Link href="/dashboard" className="block">
            <div className="bg-white rounded-lg p-6 shadow-lg hover:shadow-xl transition-shadow cursor-pointer group">
              <div className="text-3xl mb-4">📊</div>
              <h3 className="text-lg font-semibold text-gray-800 mb-2 group-hover:text-indigo-600 transition-colors">Dashboard</h3>
              <p className="text-gray-600">Track your progress and view all your study materials</p>
            </div>
          </Link>
        </div>

        {/* Call to Action */}
        <div className="space-y-4 sm:space-y-0 sm:space-x-4 sm:flex sm:justify-center">
          <Link
            href="/work"
            className="w-full sm:w-auto inline-flex items-center justify-center bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 px-8 rounded-lg transition-colors shadow-lg"
          >
            Start Working
          </Link>
          <Link
            href="/about"
            className="w-full sm:w-auto inline-flex items-center justify-center bg-white hover:bg-gray-50 text-indigo-600 font-semibold py-3 px-8 rounded-lg border-2 border-indigo-600 transition-colors"
          >
            Learn More
          </Link>
        </div>
      </div>
    </div>
  );
}
