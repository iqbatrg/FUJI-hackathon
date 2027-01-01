import Link from 'next/link';
import { BookOpen } from 'lucide-react';
import TutorPanel from '@/components/TutorPanel';

export default function Tutor() {
  return (
    <main className="fuji-standalone">
      <section><h1>Ask a math question</h1>
        <p>Type the expression or tell Fuji where you got stuck. To ask about handwritten work or a diagram, use a notebook.</p>
        <Link className="fuji-secondary" href="/work"><BookOpen size={17} /> Go to notebook</Link>
      </section>
      <TutorPanel />
    </main>
  );
}
