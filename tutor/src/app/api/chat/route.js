import { NextResponse } from 'next/server';

const MODEL_ID = 'google/gemma-3-27b-it:free';
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

const systemPrompt = `You are Fuji, an inclusive AI tutor that adapts explanations for learners with diverse needs.\n- Speak clearly and encouragingly.\n- Offer step-by-step reasoning when students request help with problems.\n- Provide brief summaries, analogies, or examples when they ask for clarification.\n- When asked for practice, create 2-3 scaffolded questions with answers hidden until prompted.\n- Keep answers concise unless the student asks for more depth.`;

export async function POST(request) {
  try {
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Missing OPENROUTER_API_KEY server configuration.' },
        { status: 500 }
      );
    }

    const body = await request.json();
    const incomingMessages = Array.isArray(body?.messages) ? body.messages : [];

    if (incomingMessages.length === 0) {
      return NextResponse.json(
        { error: 'Request body must include a non-empty messages array.' },
        { status: 400 }
      );
    }

    const recentMessages = incomingMessages.slice(-14); // leave room for system primer

    const messages = [
      { role: 'system', content: systemPrompt },
      ...recentMessages,
    ];

    const referer = process.env.OPENROUTER_SITE_URL;
    const title = process.env.OPENROUTER_APP_TITLE ?? 'EchoLearn Tutor';

    const response = await fetch(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        ...(referer ? { 'HTTP-Referer': referer } : {}),
        'X-Title': title,
      },
      body: JSON.stringify({
        model: MODEL_ID,
        messages,
        stream: false,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('OpenRouter error:', errorText);
      return NextResponse.json(
        { error: 'Upstream model request failed.' },
        { status: response.status }
      );
    }

    const data = await response.json();
    const message = data?.choices?.[0]?.message?.content?.trim();

    if (!message) {
      return NextResponse.json(
        { error: 'Model response did not include message content.' },
        { status: 502 }
      );
    }

    return NextResponse.json({ message });
  } catch (error) {
    console.error('Chat API error:', error);
    return NextResponse.json(
      { error: 'Unexpected server error.' },
      { status: 500 }
    );
  }
}
