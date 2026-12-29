import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockCookiesGet = vi.fn();
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: mockCookiesGet,
    set: vi.fn(),
    delete: vi.fn(),
  }),
  headers: async () => new Headers({ 'x-forwarded-for': '127.0.0.1' }),
}));

import { proxy } from '@/proxy';
import { GET as adminOverviewGet } from '@/app/api/admin/overview/route';
import { POST as adminCoursesPost, DELETE as adminCoursesDelete } from '@/app/api/admin/courses/route';
import { PUT as adminLessonsReorder } from '@/app/api/admin/lessons/route';
import {
  GET as adminAuthorsGet,
  POST as adminAuthorsPost,
  DELETE as adminAuthorsDelete,
} from '@/app/api/admin/courses/[courseId]/authors/route';
import {
  GET as adminCategoriesGet,
  POST as adminCategoriesPost,
} from '@/app/api/admin/categories/route';
import {
  GET as adminVideosGet,
  POST as adminVideosPost,
  DELETE as adminVideosDelete,
} from '@/app/api/admin/videos/route';
import { GET as mediaStreamGet } from '@/app/api/media/stream/[videoId]/route';
import { checkCourseAccess } from '@/lib/auth/permissions';
import { POST as loginPost } from '@/app/api/auth/login/route';
import { POST as resendVerificationPost } from '@/app/api/auth/resend-verification/route';
import {
  PUT as adminUsersPut,
  DELETE as adminUsersDelete,
} from '@/app/api/admin/users/route';
import {
  PUT as adminCommercialPut,
  DELETE as adminCommercialDelete,
} from '@/app/api/admin/commercial/route';
import {
  POST as adminPlansPost,
  PATCH as adminPlansPatch,
  DELETE as adminPlansDelete,
} from '@/app/api/admin/plans/route';
import { POST as adminAiAssistantPost } from '@/app/api/admin/ai-assistant/route';
import { POST as adminPaymentRefundPost } from '@/app/api/admin/payments/refund/route';
import { POST as cancelSubscriptionPost } from '@/app/api/payments/subscriptions/[id]/cancel/route';
import {
  GET as adminAnnouncementsGet,
  POST as adminAnnouncementsPost,
  PUT as adminAnnouncementsPut,
  DELETE as adminAnnouncementsDelete,
} from '@/app/api/admin/announcements/route';
import { PATCH as adminSubscriptionsPatch } from '@/app/api/admin/subscriptions/route';
import { GET as certificateDownloadGet } from '@/app/api/certificates/[id]/download/route';
import {
  GET as certSettingsGet,
  PUT as certSettingsPut,
} from '@/app/api/admin/certificate-settings/route';
import { POST as chatPost } from '@/app/api/chat/route';
import { GET as paymentStatusGet } from '@/app/api/payments/status/route';
import { POST as paymentCheckoutPost } from '@/app/api/payments/checkout/route';
import { POST as webhookPost } from '@/app/api/webhooks/mercadopago/route';

describe('API Route Security & Proxy Integration Tests', () => {
  beforeEach(() => {
    mockCookiesGet.mockReturnValue(undefined);
    delete process.env.DATABASE_URL;
  });

  it('proxy redirects anonymous users away from /admin and /dashboard and sets security headers', () => {
    const adminReq = new NextRequest('http://localhost:3000/admin');
    const adminRes = proxy(adminReq);
    expect(adminRes.status).toBe(307);
    expect(adminRes.headers.get('location')).toContain('/login?next=%2Fadmin');

    const dashReq = new NextRequest('http://localhost:3000/dashboard');
    const dashRes = proxy(dashReq);
    expect(dashRes.status).toBe(307);
    expect(dashRes.headers.get('location')).toContain('/login?next=%2Fdashboard');

    const pubReq = new NextRequest('http://localhost:3000/explorar');
    const pubRes = proxy(pubReq);
    expect(pubRes.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(pubRes.headers.get('X-Frame-Options')).toBe('SAMEORIGIN');
    expect(pubRes.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
  });

  it('rejects unauthenticated requests to protected admin and payment routes', async () => {
    const adminRes = await adminOverviewGet();
    expect(adminRes.status).toBe(401);

    const sameOriginHeaders = {
      'Content-Type': 'application/json',
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
    };

    const createCourseRes = await adminCoursesPost(
      new Request('http://localhost:3000/api/admin/courses', {
        method: 'POST',
        headers: sameOriginHeaders,
        body: JSON.stringify({ title: 'Nuevo', description: 'Desc', category: 'Álgebra' }),
      })
    );
    expect(createCourseRes.status).toBe(401);

    const deleteCourseRes = await adminCoursesDelete(
      new Request('http://localhost:3000/api/admin/courses?id=fake', {
        method: 'DELETE',
        headers: sameOriginHeaders,
      })
    );
    expect(deleteCourseRes.status).toBe(401);

    const reorderLessonsRes = await adminLessonsReorder(
      new Request('http://localhost:3000/api/admin/lessons', {
        method: 'PUT',
        headers: sameOriginHeaders,
        body: JSON.stringify({ unitId: 'u1', orderedLessonIds: ['l1', 'l2'] }),
      })
    );
    expect(reorderLessonsRes.status).toBe(401);

    const authorsCtx = { params: Promise.resolve({ courseId: 'course-1' }) };
    const authorsGetRes = await adminAuthorsGet(
      new Request('http://localhost:3000/api/admin/courses/course-1/authors'),
      authorsCtx
    );
    expect(authorsGetRes.status).toBe(401);

    const authorsPostRes = await adminAuthorsPost(
      new Request('http://localhost:3000/api/admin/courses/course-1/authors', {
        method: 'POST',
        headers: sameOriginHeaders,
        body: JSON.stringify({ email: 'coauthor@example.com' }),
      }),
      authorsCtx
    );
    expect(authorsPostRes.status).toBe(401);

    const authorsDeleteRes = await adminAuthorsDelete(
      new Request('http://localhost:3000/api/admin/courses/course-1/authors?userId=u2', {
        method: 'DELETE',
        headers: sameOriginHeaders,
      }),
      authorsCtx
    );
    expect(authorsDeleteRes.status).toBe(401);

    const categoriesGetRes = await adminCategoriesGet();
    expect(categoriesGetRes.status).toBe(401);

    const categoriesPostRes = await adminCategoriesPost(
      new Request('http://localhost:3000/api/admin/categories', {
        method: 'POST',
        headers: sameOriginHeaders,
        body: JSON.stringify({ name: 'Estadística' }),
      })
    );
    expect(categoriesPostRes.status).toBe(401);

    const adminUsersPutRes = await adminUsersPut(
      new Request('http://localhost:3000/api/admin/users', {
        method: 'PUT',
        headers: sameOriginHeaders,
        body: JSON.stringify({ userId: 'u-1', action: 'SEND_VERIFICATION' }),
      })
    );
    expect(adminUsersPutRes.status).toBe(401);

    const adminUsersDeleteRes = await adminUsersDelete(
      new Request('http://localhost:3000/api/admin/users?userId=u-1', {
        method: 'DELETE',
        headers: sameOriginHeaders,
      })
    );
    expect(adminUsersDeleteRes.status).toBe(401);

    const commercialPutRes = await adminCommercialPut(
      new Request('http://localhost:3000/api/admin/commercial', {
        method: 'PUT',
        headers: sameOriginHeaders,
        body: JSON.stringify({ id: 'cp-1', discountValue: 20 }),
      })
    );
    expect(commercialPutRes.status).toBe(401);

    const commercialDeleteRes = await adminCommercialDelete(
      new Request('http://localhost:3000/api/admin/commercial?couponId=cp-1', {
        method: 'DELETE',
        headers: sameOriginHeaders,
      })
    );
    expect(commercialDeleteRes.status).toBe(401);

    const crossOriginHeaders = {
      'Content-Type': 'application/json',
      host: 'localhost:3000',
      origin: 'https://evil-attacker.example',
    };
    expect(
      (
        await adminPlansPost(
          new Request('http://localhost:3000/api/admin/plans', {
            method: 'POST',
            headers: sameOriginHeaders,
            body: JSON.stringify({
              name: 'Plan Pro',
              billingInterval: 'MONTHLY',
              priceCents: 1000000,
              dailyAiTokenLimit: 250000,
            }),
          })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await adminPlansPatch(
          new Request('http://localhost:3000/api/admin/plans', {
            method: 'PATCH',
            headers: sameOriginHeaders,
            body: JSON.stringify({ id: 'plan-1', name: 'Plan Editado' }),
          })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await adminPlansDelete(
          new Request('http://localhost:3000/api/admin/plans?id=plan-1', {
            method: 'DELETE',
            headers: sameOriginHeaders,
          })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await adminPlansPost(
          new Request('http://localhost:3000/api/admin/plans', {
            method: 'POST',
            headers: crossOriginHeaders,
            body: JSON.stringify({
              name: 'Plan Evil',
              billingInterval: 'MONTHLY',
              priceCents: 1000,
              dailyAiTokenLimit: 1000,
            }),
          })
        )
      ).status
    ).toBe(403);
    expect(
      (
        await adminPlansPatch(
          new Request('http://localhost:3000/api/admin/plans', {
            method: 'PATCH',
            headers: crossOriginHeaders,
            body: JSON.stringify({ id: 'plan-1', isActive: false }),
          })
        )
      ).status
    ).toBe(403);
    expect(
      (
        await adminPlansDelete(
          new Request('http://localhost:3000/api/admin/plans?id=plan-1', {
            method: 'DELETE',
            headers: crossOriginHeaders,
          })
        )
      ).status
    ).toBe(403);

    expect(
      (
        await adminAiAssistantPost(
          new Request('http://localhost:3000/api/admin/ai-assistant', {
            method: 'POST',
            headers: sameOriginHeaders,
            body: JSON.stringify({
              courseId: 'course-1',
              mode: 'format_latex',
              sourceText: 'f(x) <= M',
            }),
          })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await adminAiAssistantPost(
          new Request('http://localhost:3000/api/admin/ai-assistant', {
            method: 'POST',
            headers: crossOriginHeaders,
            body: JSON.stringify({
              courseId: 'course-1',
              mode: 'format_latex',
              sourceText: 'f(x) <= M',
            }),
          })
        )
      ).status
    ).toBe(403);

    const refundUnauthRes = await adminPaymentRefundPost(
      new Request('http://localhost:3000/api/admin/payments/refund', {
        method: 'POST',
        headers: sameOriginHeaders,
        body: JSON.stringify({ paymentId: 'pay-1', mode: 'FULL' }),
      })
    );
    expect(refundUnauthRes.status).toBe(401);

    const refundCsrfRes = await adminPaymentRefundPost(
      new Request('http://localhost:3000/api/admin/payments/refund', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          host: 'localhost:3000',
          origin: 'https://evil-attacker.example',
        },
        body: JSON.stringify({ paymentId: 'pay-1', mode: 'FULL' }),
      })
    );
    expect(refundCsrfRes.status).toBe(403);

    const cancelCtx = { params: Promise.resolve({ id: 'sub-1' }) };
    const cancelUnauthRes = await cancelSubscriptionPost(
      new Request('http://localhost:3000/api/payments/subscriptions/sub-1/cancel', {
        method: 'POST',
        headers: sameOriginHeaders,
      }),
      cancelCtx
    );
    expect(cancelUnauthRes.status).toBe(401);

    const cancelCsrfRes = await cancelSubscriptionPost(
      new Request('http://localhost:3000/api/payments/subscriptions/sub-1/cancel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          host: 'localhost:3000',
          origin: 'https://evil-attacker.example',
        },
      }),
      cancelCtx
    );
    expect(cancelCsrfRes.status).toBe(403);

    expect((await adminAnnouncementsGet()).status).toBe(401);
    expect(
      (
        await adminAnnouncementsPost(
          new Request('http://localhost:3000/api/admin/announcements', {
            method: 'POST',
            headers: sameOriginHeaders,
            body: JSON.stringify({ message: 'Promo 20% OFF' }),
          })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await adminAnnouncementsPost(
          new Request('http://localhost:3000/api/admin/announcements', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              host: 'localhost:3000',
              origin: 'https://evil-attacker.example',
            },
            body: JSON.stringify({ message: 'Promo 20% OFF' }),
          })
        )
      ).status
    ).toBe(403);
    expect(
      (
        await adminAnnouncementsPut(
          new Request('http://localhost:3000/api/admin/announcements', {
            method: 'PUT',
            headers: sameOriginHeaders,
            body: JSON.stringify({ id: 'ann-1', isActive: false }),
          })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await adminAnnouncementsDelete(
          new Request('http://localhost:3000/api/admin/announcements?id=ann-1', {
            method: 'DELETE',
            headers: sameOriginHeaders,
          })
        )
      ).status
    ).toBe(401);

    expect(
      (
        await adminSubscriptionsPatch(
          new Request('http://localhost:3000/api/admin/subscriptions', {
            method: 'PATCH',
            headers: sameOriginHeaders,
            body: JSON.stringify({ id: 'sub-1', status: 'PAUSED' }),
          })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await adminSubscriptionsPatch(
          new Request('http://localhost:3000/api/admin/subscriptions', {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              host: 'localhost:3000',
              origin: 'https://evil-attacker.example',
            },
            body: JSON.stringify({ id: 'sub-1', status: 'PAUSED' }),
          })
        )
      ).status
    ).toBe(403);

    expect(
      (
        await certificateDownloadGet(
          new Request('http://localhost:3000/api/certificates/cert-1/download'),
          { params: Promise.resolve({ id: 'cert-1' }) }
        )
      ).status
    ).toBe(401);

    expect((await certSettingsGet()).status).toBe(401);
    expect(
      (
        await certSettingsPut(
          new Request('http://localhost:3000/api/admin/certificate-settings', {
            method: 'PUT',
            headers: sameOriginHeaders,
            body: JSON.stringify({ directorName: 'Dir' }),
          })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await certSettingsPut(
          new Request('http://localhost:3000/api/admin/certificate-settings', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              host: 'localhost:3000',
              origin: 'https://evil-attacker.example',
            },
            body: JSON.stringify({ directorName: 'Dir' }),
          })
        )
      ).status
    ).toBe(403);

    const videosGetRes = await adminVideosGet(
      new Request('http://localhost:3000/api/admin/videos?courseId=course-1')
    );
    expect(videosGetRes.status).toBe(401);

    const videosPostRes = await adminVideosPost(
      new Request('http://localhost:3000/api/admin/videos', {
        method: 'POST',
        headers: sameOriginHeaders,
        body: JSON.stringify({
          courseId: 'course-1',
          title: 'Clase 1',
          youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        }),
      })
    );
    expect(videosPostRes.status).toBe(401);

    const videosDeleteRes = await adminVideosDelete(
      new Request('http://localhost:3000/api/admin/videos?id=vid-1', {
        method: 'DELETE',
        headers: sameOriginHeaders,
      })
    );
    expect(videosDeleteRes.status).toBe(401);

    const streamNoTokenRes = await mediaStreamGet(
      new Request('http://localhost:3000/api/media/stream/vid-1'),
      { params: Promise.resolve({ videoId: 'vid-1' }) }
    );
    expect(streamNoTokenRes.status).toBe(403);

    const streamBadTokenRes = await mediaStreamGet(
      new Request('http://localhost:3000/api/media/stream/vid-1?token=fake.sig'),
      { params: Promise.resolve({ videoId: 'vid-1' }) }
    );
    expect(streamBadTokenRes.status).toBe(403);

    const previewAccess = await checkCourseAccess(null, 'paid-course', {
      lessonIsFreePreview: true,
    });
    expect(previewAccess).toEqual({ allowed: true, reason: 'FREE_PREVIEW' });

    const { prisma } = await import('@/lib/db/prisma');
    process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/emanuelp';
    const findUniqueSpy = vi.spyOn(prisma.course, 'findUnique').mockResolvedValueOnce({
      id: 'c-geom',
      accessMode: 'SUBSCRIPTION',
      status: 'PUBLISHED',
    } as never);
    try {
      const subLockedAccess = await checkCourseAccess(null, 'geometria-diferencial');
      expect(subLockedAccess).toEqual({ allowed: false, reason: 'AUTH_REQUIRED' });
    } finally {
      findUniqueSpy.mockRestore();
      delete process.env.DATABASE_URL;
    }

    const statusRes = await paymentStatusGet(
      new Request('http://localhost:3000/api/payments/status?ref=test')
    );
    expect(statusRes.status).toBe(401);

    const checkoutRes = await paymentCheckoutPost(
      new Request('http://localhost:3000/api/payments/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
        },
        body: JSON.stringify({ courseSlug: 'estructuras-algebraicas' }),
      })
    );
    expect(checkoutRes.status).toBe(401);
  });

  it('blocks cross-origin mutations via CSRF Origin check and validates login payload', async () => {
    const csrfRes = await loginPost(
      new Request('http://localhost:3000/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          host: 'localhost:3000',
          origin: 'https://evil-attacker.example',
        },
        body: JSON.stringify({ email: 'a@b.com', password: 'secret' }),
      })
    );
    expect(csrfRes.status).toBe(403);

    process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/emanuelp';
    const badBodyRes = await loginPost(
      new Request('http://localhost:3000/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
        },
        body: JSON.stringify({ email: 'not-an-email', password: '' }),
      })
    );
    expect(badBodyRes.status).toBe(400);

    const resendCsrfRes = await resendVerificationPost(
      new Request('http://localhost:3000/api/auth/resend-verification', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          host: 'localhost:3000',
          origin: 'https://evil-attacker.example',
        },
        body: JSON.stringify({ email: 'a@b.com' }),
      })
    );
    expect(resendCsrfRes.status).toBe(403);

    const resendBadBodyRes = await resendVerificationPost(
      new Request('http://localhost:3000/api/auth/resend-verification', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
        },
        body: JSON.stringify({ email: 'not-an-email' }),
      })
    );
    expect(resendBadBodyRes.status).toBe(400);
  });

  it('rejects empty messages in /api/chat and unverified webhooks cleanly', async () => {
    const chatRes = await chatPost(
      new Request('http://localhost:3000/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          host: 'localhost:3000',
          origin: 'http://localhost:3000',
        },
        body: JSON.stringify({ message: '   ' }),
      })
    );
    expect(chatRes.status).toBe(400);

    const whRes = await webhookPost(
      new Request('http://localhost:3000/api/webhooks/mercadopago', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-signature': 'ts=123,v1=invalid',
          'x-request-id': 'req-1',
        },
        body: JSON.stringify({ type: 'payment', data: { id: '999' } }),
      })
    );
    // Without DATABASE_URL configured returns 503 with signatureValid=false
    expect(whRes.status).toBe(503);
    const json = await whRes.json();
    expect(json.signatureValid).toBe(false);
  });
});
