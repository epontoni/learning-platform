-- CreateTable
CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseCategory" (
    "courseId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourseCategory_pkey" PRIMARY KEY ("courseId","categoryId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Category_slug_key" ON "Category"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Category_name_key" ON "Category"("name");

-- CreateIndex
CREATE INDEX "Category_name_idx" ON "Category"("name");

-- CreateIndex
CREATE INDEX "CourseCategory_categoryId_idx" ON "CourseCategory"("categoryId");

-- AddForeignKey
ALTER TABLE "CourseCategory" ADD CONSTRAINT "CourseCategory_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseCategory" ADD CONSTRAINT "CourseCategory_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill existing course categories
INSERT INTO "Category" ("id", "slug", "name", "createdAt", "updatedAt")
SELECT
  'cat_' || substr(md5(trim("category")), 1, 20),
  COALESCE(
    NULLIF(
      trim(both '-' from regexp_replace(
        translate(lower(trim("category")), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun'),
        '[^a-z0-9]+', '-', 'g'
      )),
      ''
    ),
    'cat-' || substr(md5(trim("category")), 1, 8)
  ),
  trim("category"),
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM (SELECT DISTINCT trim("category") AS "category" FROM "Course" WHERE trim("category") <> '') AS distinct_cats
ON CONFLICT DO NOTHING;

INSERT INTO "CourseCategory" ("courseId", "categoryId", "createdAt")
SELECT c."id", cat."id", CURRENT_TIMESTAMP
FROM "Course" c
JOIN "Category" cat ON cat."name" = trim(c."category")
ON CONFLICT DO NOTHING;
