import { NextRequest, NextResponse } from 'next/server';
import { YoutubeTranscript } from 'youtube-transcript';
import { Anthropic } from '@anthropic-ai/sdk';

export async function POST(request: NextRequest) {
  try {
    const { videoId } = await request.json();

    if (!videoId) {
      return NextResponse.json(
        { error: 'Video ID is required' },
        { status: 400 }
      );
    }

    // Fetch transcript
    let transcript;
    try {
      const transcriptData = await YoutubeTranscript.fetchTranscript(videoId);
      transcript = transcriptData.map((item: any) => item.text).join(' ');
    } catch (err) {
      return NextResponse.json(
        { error: 'Could not fetch transcript. Make sure the video has captions enabled.' },
        { status: 400 }
      );
    }

    if (!transcript || transcript.length < 50) {
      return NextResponse.json(
        { error: 'Transcript is too short or unavailable' },
        { status: 400 }
      );
    }

    // Use Claude API to summarize
    const apiKey = process.env.ANTHROPIC_API_KEY;

    if (!apiKey) {
      // Fallback to basic summarization if no API key
      const summary = generateBasicSummary(transcript);
      return NextResponse.json({ summary });
    }

    const anthropic = new Anthropic({ apiKey });

    const message = await anthropic.messages.create({
      model: 'claude-3-5-sonnet-20241022',
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: `Please provide a comprehensive summary of this YouTube video transcript. Include:
1. Main topic and key points
2. Important insights or takeaways
3. Any conclusions or recommendations

Transcript:
${transcript.slice(0, 100000)}` // Limit to ~100k chars to avoid token limits
        }
      ]
    });

    const summary = message.content[0].type === 'text' ? message.content[0].text : '';

    return NextResponse.json({ summary });
  } catch (error: any) {
    console.error('Error:', error);
    return NextResponse.json(
      { error: error.message || 'An error occurred while processing the video' },
      { status: 500 }
    );
  }
}

function generateBasicSummary(transcript: string): string {
  const words = transcript.split(' ');
  const sentenceCount = 5;
  const wordsPerSentence = Math.floor(words.length / sentenceCount);

  let summary = '📌 Summary (Basic Mode):\n\n';

  // Extract key portions of the transcript
  const intro = words.slice(0, 100).join(' ');
  const middle = words.slice(Math.floor(words.length / 2) - 50, Math.floor(words.length / 2) + 50).join(' ');
  const end = words.slice(-100).join(' ');

  summary += `This video discusses: ${intro.slice(0, 200)}...\n\n`;
  summary += `Key points include: ${middle.slice(0, 200)}...\n\n`;
  summary += `Conclusion: ${end.slice(0, 200)}...\n\n`;
  summary += `\nNote: For better AI-powered summaries, configure ANTHROPIC_API_KEY environment variable.`;

  return summary;
}
