-- CreateEnum
CREATE TYPE "ShiftKind" AS ENUM ('morning', 'afternoon', 'evening', 'night');

-- AlterTable
ALTER TABLE "PendingAction" ALTER COLUMN "appointmentId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "Shift" (
    "id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "shift" "ShiftKind" NOT NULL,
    "visitorFamilyMemberId" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Shift_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Shift_date_idx" ON "Shift"("date");

-- CreateIndex
CREATE UNIQUE INDEX "Shift_date_shift_key" ON "Shift"("date", "shift");

-- AddForeignKey
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_visitorFamilyMemberId_fkey" FOREIGN KEY ("visitorFamilyMemberId") REFERENCES "FamilyMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
