import Link from 'next/link';

export default function About() {
  const features = [
    {
      icon: '📄',
      title: 'PDF Annotation',
      description: 'Upload, view, and annotate PDF documents with our powerful drawing tools. Export your annotated files with ease.'
    },
    {
      icon: '🤖',
      title: 'AI Tutor',
      description: 'Get instant help from our AI-powered tutor. Ask questions, get explanations, and receive personalized guidance.'
    },
    {
      icon: '📊',
      title: 'Progress Tracking',
      description: 'Monitor your learning progress with detailed analytics and insights into your study habits.'
    },
    {
      icon: '🎯',
      title: 'Smart Learning',
      description: 'Personalized recommendations and adaptive learning paths tailored to your academic needs.'
    },
    {
      icon: '💾',
      title: 'Cloud Storage',
      description: 'All your files are securely stored and accessible from anywhere, anytime.'
    },
    {
      icon: '⚡',
      title: 'Fast & Responsive',
      description: 'Built with modern technologies for a smooth, lightning-fast user experience.'
    }
  ];

  const team = [
    { role: 'AI & Backend', icon: '🧠' },
    { role: 'Frontend Development', icon: '💻' },
    { role: 'UI/UX Design', icon: '🎨' },
    { role: 'Product Strategy', icon: '📈' }
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50">
      {/* Hero Section */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-6 py-16 text-center">
          <Link href="/" className="inline-flex items-center text-indigo-600 hover:text-indigo-700 mb-6">
            <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to Home
          </Link>
          <h1 className="text-5xl font-bold text-gray-900 mb-4">
            About <span className="text-indigo-600">TutorApp</span>
          </h1>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto leading-relaxed">
            Your all-in-one learning companion, combining powerful PDF tools with AI-powered tutoring 
            to help you succeed in your academic journey.
          </p>
        </div>
      </div>

      {/* Mission Section */}
      <div className="max-w-6xl mx-auto px-6 py-16">
        <div className="bg-white rounded-2xl shadow-xl p-12 mb-16">
          <div className="text-center mb-8">
            <div className="text-6xl mb-4">🎓</div>
            <h2 className="text-3xl font-bold text-gray-900 mb-4">Our Mission</h2>
          </div>
          <p className="text-lg text-gray-700 leading-relaxed text-center max-w-3xl mx-auto">
            We believe that every student deserves access to personalizeds, high-quality educational support. 
            TutorApp combines cutting-edge AI technology with intuitive tools to make learning more effective, 
            engaging, and accessible for everyone. Whether you&apos;re tackling homework, preparing for exams, or 
            exploring new concepts, we&apos;re here to help you achieve your goals.
          </p>
        </div>

        {/* Features Grid */}
        <div className="mb-16">
          <h2 className="text-3xl font-bold text-gray-900 text-center mb-12">Features</h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feature, index) => (
              <div 
                key={index}
                className="bg-white rounded-xl shadow-sm p-6 border border-gray-100 hover:shadow-lg transition-all hover:-translate-y-1"
              >
                <div className="text-4xl mb-4">{feature.icon}</div>
                <h3 className="text-xl font-bold text-gray-900 mb-2">{feature.title}</h3>
                <p className="text-gray-600 leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Technology Stack */}
        <div className="bg-gradient-to-br from-indigo-600 to-purple-600 rounded-2xl shadow-xl p-12 mb-16 text-white">
          <div className="text-center mb-8">
            <div className="text-6xl mb-4">⚙️</div>
            <h2 className="text-3xl font-bold mb-4">Built with Modern Technology</h2>
            <p className="text-indigo-100 text-lg max-w-2xl mx-auto">
              TutorApp is powered by cutting-edge technologies to deliver a fast, reliable, and secure experience.
            </p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mt-8">
            <div className="bg-white bg-opacity-10 backdrop-blur-sm rounded-xl p-6 text-center">
              <div className="text-3xl mb-2">⚛️</div>
              <div className="font-bold">Next.js</div>
              <div className="text-sm text-indigo-200">React Framework</div>
            </div>
            <div className="bg-white bg-opacity-10 backdrop-blur-sm rounded-xl p-6 text-center">
              <div className="text-3xl mb-2">🎨</div>
              <div className="font-bold">Tailwind CSS</div>
              <div className="text-sm text-indigo-200">Styling</div>
            </div>
            <div className="bg-white bg-opacity-10 backdrop-blur-sm rounded-xl p-6 text-center">
              <div className="text-3xl mb-2">📄</div>
              <div className="font-bold">PDF.js</div>
              <div className="text-sm text-indigo-200">PDF Rendering</div>
            </div>
            <div className="bg-white bg-opacity-10 backdrop-blur-sm rounded-xl p-6 text-center">
              <div className="text-3xl mb-2">🤖</div>
              <div className="font-bold">AI Models</div>
              <div className="text-sm text-indigo-200">Smart Tutoring</div>
            </div>
          </div>
        </div>

        {/* Team Section */}
        <div className="bg-white rounded-2xl shadow-xl p-12 mb-16">
          <div className="text-center mb-8">
            <div className="text-6xl mb-4">👥</div>
            <h2 className="text-3xl font-bold text-gray-900 mb-4">Built for CodeRed Hackathon</h2>
            <p className="text-gray-600 text-lg max-w-2xl mx-auto">
              Created with passion by a dedicated team focused on making education more accessible and effective.
            </p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mt-8">
            {team.map((member, index) => (
              <div key={index} className="text-center p-6 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors">
                <div className="text-4xl mb-3">{member.icon}</div>
                <div className="font-semibold text-gray-900">{member.role}</div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA Section */}
        <div className="text-center">
          <h2 className="text-3xl font-bold text-gray-900 mb-6">Ready to Get Started?</h2>
          <p className="text-gray-600 text-lg mb-8 max-w-2xl mx-auto">
            Join thousands of students who are already using TutorApp to achieve their academic goals.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/work">
              <button className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-8 py-4 rounded-lg shadow-lg transition-colors">
                Upload Your First PDF
              </button>
            </Link>
            <Link href="/tutor">
              <button className="bg-white hover:bg-gray-50 text-indigo-600 font-semibold px-8 py-4 rounded-lg border-2 border-indigo-600 transition-colors">
                Talk to AI Tutor
              </button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
