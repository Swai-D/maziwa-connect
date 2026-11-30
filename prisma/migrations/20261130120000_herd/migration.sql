-- CreateEnum
CREATE TYPE "AnimalSex" AS ENUM ('FEMALE', 'MALE');

-- CreateEnum
CREATE TYPE "AnimalStatus" AS ENUM ('ACTIVE', 'SOLD', 'DIED');

-- CreateTable
CREATE TABLE "Animal" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "farmerId" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    "sex" "AnimalSex" NOT NULL DEFAULT 'FEMALE',
    "breed" TEXT,
    "birthDate" DATE,
    "status" "AnimalStatus" NOT NULL DEFAULT 'ACTIVE',
    "lastVaccinatedAt" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Animal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Animal_organizationId_farmerId_idx" ON "Animal"("organizationId", "farmerId");

-- CreateIndex
CREATE UNIQUE INDEX "Animal_farmerId_tag_key" ON "Animal"("farmerId", "tag");

-- AddForeignKey
ALTER TABLE "Animal" ADD CONSTRAINT "Animal_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Animal" ADD CONSTRAINT "Animal_farmerId_fkey" FOREIGN KEY ("farmerId") REFERENCES "Farmer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
