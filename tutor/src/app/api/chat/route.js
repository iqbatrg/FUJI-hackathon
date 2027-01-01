import { postTutor } from '@/lib/tutor-server.mjs';

export const runtime = 'nodejs';

export function POST(request) {
  return postTutor(request, { legacy: true });
}
