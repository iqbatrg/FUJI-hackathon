import { postVoice } from '@/lib/tutor-server.mjs';

export const runtime = 'nodejs';

export function POST(request) {
  return postVoice(request);
}
