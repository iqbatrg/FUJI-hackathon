import Link from 'next/link';
import { ArrowUpRight, BookOpen, PenLine, ScanLine, Sparkles } from 'lucide-react';

export default function Home() {
  return (
    <main className="fuji-home">
      <div className="fuji-hero">
        <section>
          <h1>Math makes more sense<br />on the page.</h1>
          <p>Write on a worksheet, hear a hint when you slip up, or hold the mic to ask a question without leaving the page.</p>
          <Link className="fuji-primary" href="/work"><BookOpen size={19} /> Open notebook <ArrowUpRight size={19} /></Link>
          <p className="fuji-hero-note">From fractions and geometry to calculus and differential equations.</p>
        </section>
        <div className="fuji-hero-preview" aria-label="Example of checking a step">
          <div className="fuji-preview-top"><PenLine size={17} /> Algebra notebook</div>
          <div className="fuji-preview-sheet">
            <span>4x + 7 = 19</span>
            <span className="fuji-preview-step">4x = 12</span>
            <div className="fuji-preview-hint"><Sparkles size={19} /><p><strong>That step is right.</strong> You subtracted 7 from both sides. What would undo the multiplication by 4?</p></div>
          </div>
        </div>
      </div>
      <section className="fuji-home-features" aria-label="Notebook features">
        <div><PenLine size={22} /><h2>Work the way you write</h2><p>Start on blank paper or annotate a PDF with pen, highlighter, and eraser.</p></div>
        <div><ScanLine size={22} /><h2>Ask about one step</h2><p>Select a handwritten line or diagram. With live tutoring connected, hear a hint and see the math alongside it.</p></div>
        <div><BookOpen size={22} /><h2>Keep your notes</h2><p>Reopen notebooks on this device, or export a page or the full notebook as a PDF.</p></div>
      </section>
    </main>
  );
}
