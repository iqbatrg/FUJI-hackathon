import Link from 'next/link';
import { BookOpen, GraduationCap, Sparkles } from 'lucide-react';
import 'katex/dist/katex.min.css';
import './globals.css';

export const metadata = {
  title: 'FujiVoice — Math notebook',
  description: 'Work through math on the page, from foundations to differential equations.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="fuji">
        <header className="fuji-top">
          <Link className="fuji-brand" href="/">
            <span><BookOpen size={21} aria-hidden="true" /></span> FujiVoice
          </Link>
          <nav aria-label="Main">
            <Link href="/work"><GraduationCap size={17} /> Notebook</Link>
            <Link href="/tutor"><Sparkles size={15} /> Ask Fuji</Link>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
