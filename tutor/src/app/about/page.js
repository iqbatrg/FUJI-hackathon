import Link from 'next/link';

export default function About() {
  return <main className="fuji-simple">
    <h1>About FujiVoice</h1>
    <p>FujiVoice helps learners work through math one step at a time, from foundations and high school math through calculus and differential equations.</p>
    <p>Notebooks are saved in this browser. Live questions include recent chat context. A typed question sends only the work you select. Voice questions use your selection or the current page; automatic checks use the current page after a pause.</p>
    <p>Turn off voice to stop speech and pause automatic checks. In practice mode, sample hints are prewritten and mic tests stay on your device.</p>
    <Link href="/work" className="fuji-primary">Open notebook</Link>
  </main>;
}
