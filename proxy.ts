import { NextRequest, NextResponse } from 'next/server';
import { expectedBasicAuthorization } from './lib/basic-auth';

export function proxy(request: NextRequest) {
  const expected = expectedBasicAuthorization();
  if (!expected) {
    return new NextResponse('A autenticação do Credit Control não foi configurada.', {
      status: 503,
      headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  if (request.headers.get('authorization') !== expected) {
    return new NextResponse('Acesso restrito ao Credit Control.', {
      status: 401,
      headers: {
        'WWW-Authenticate': 'Basic realm="Credit Control", charset="UTF-8"',
        'Cache-Control': 'no-store',
        'Content-Type': 'text/plain; charset=utf-8',
      },
    });
  }
  const response = NextResponse.next();
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|api/health).*)'],
};
