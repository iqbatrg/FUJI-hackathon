import { getTutorStatus, postTutor } from '@/lib/tutor-server.mjs';

export const runtime = 'nodejs';

export function GET() {
  return getTutorStatus();
}

export function POST(request) {
  return postTutor(request);
}
