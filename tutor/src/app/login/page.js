import Link from 'next/link';

export default function Login() {
  return <main className="fuji-simple"><h1>No account needed</h1><p>Notebooks are saved in this browser. Export a PDF to keep a copy or move it to another device.</p>
    <Link href="/work" className="fuji-primary">Open notebook</Link></main>;
}
