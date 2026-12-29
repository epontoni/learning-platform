CREATE TABLE "SiteAnnouncement" (
    "id" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "badgeText" TEXT NOT NULL DEFAULT '',
    "couponCode" TEXT,
    "ctaLabel" TEXT,
    "ctaUrl" TEXT,
    "variant" TEXT NOT NULL DEFAULT 'PROMO',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "priority" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteAnnouncement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SiteAnnouncement_isActive_startsAt_endsAt_idx" ON "SiteAnnouncement"("isActive", "startsAt", "endsAt");
