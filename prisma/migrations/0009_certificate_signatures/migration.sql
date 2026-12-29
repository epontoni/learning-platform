CREATE TABLE "CertificateSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "directorName" TEXT NOT NULL DEFAULT 'Prof. Emanuel Pontoni',
    "directorTitle" TEXT NOT NULL DEFAULT 'Dirección Académica · Emanuel.P',
    "directorSignatureUrl" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CertificateSettings_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Course"
  ADD COLUMN "authorSignatureName" TEXT,
  ADD COLUMN "authorSignatureTitle" TEXT,
  ADD COLUMN "authorSignatureUrl" TEXT;

UPDATE "Certificate"
  SET "code" = 'CERT-' || SUBSTRING("code" FROM 4)
  WHERE "code" LIKE 'EP-%';
