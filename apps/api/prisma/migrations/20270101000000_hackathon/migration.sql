ALTER TYPE "Role" ADD VALUE 'CONTRACTOR';
ALTER TABLE "User" ADD CONSTRAINT "demo_contractor_only"
 CHECK ("role"::text <> 'CONTRACTOR' OR ("dataset" = 'demo' AND "origin" = 'seeded'));
CREATE TABLE "DemoDepartment" (
  "officerId" UUID PRIMARY KEY REFERENCES "User"("id"),
  "name" TEXT NOT NULL UNIQUE
);
CREATE TABLE "DemoFirmAccess" (
  "userId" UUID PRIMARY KEY REFERENCES "User"("id"),
  "contractorId" UUID NOT NULL REFERENCES "Contractor"("id")
);
