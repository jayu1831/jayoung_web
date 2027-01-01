import { Resend } from 'resend';
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const { title, name, email, message } = await request.json();

    if (!title || !name || !email || !message) {
      return NextResponse.json({ error: '모든 필드를 입력해주세요.' }, { status: 400 });
    }

    const resend = new Resend(process.env.RESEND_API_KEY);
    await resend.emails.send({
      from: 'onboarding@resend.dev',
      to: 'jin3744@gmail.com',
      subject: `[문의] ${title}`,
      html: `
        <h2>홈페이지 문의가 접수되었습니다</h2>
        <p><strong>제목:</strong> ${title}</p>
        <p><strong>이름/연락처:</strong> ${name}</p>
        <p><strong>이메일:</strong> ${email}</p>
        <p><strong>메시지:</strong></p>
        <p>${message.replace(/\n/g, '<br>')}</p>
      `,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: '전송 실패' }, { status: 500 });
  }
}
